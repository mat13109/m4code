import { TextGenerationError } from "@t3tools/contracts/git";
import type * as IdAllocator from "@t3tools/provider-core/server/IdAllocator";
import * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import {
  defaultProviderContinuationIdentity,
  type ProviderDriver,
} from "@t3tools/provider-core/server/driver";
import { ProviderDriverError } from "@t3tools/provider-core/server/errors";
import { mergeProviderInstanceEnvironment } from "@t3tools/provider-core/server/instanceEnvironment";
import { withInstanceIdentity } from "@t3tools/provider-core/server/instanceIdentity";
import { makeManagedServerProvider } from "@t3tools/provider-core/server/managedProvider";
import { expandHomePath } from "@t3tools/provider-core/server/pathExpansion";
import {
  buildServerProvider,
  DEFAULT_TIMEOUT_MS,
  isCommandMissingCause,
  type ProviderProbeResult,
  providerProbeEnvironment,
  resolveProviderProbeTimeoutMs,
  spawnAndCollect,
} from "@t3tools/provider-core/server/snapshotProbe";
import { fromRunner } from "@t3tools/provider-core/server/textGenerationOperations";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { makeAdapter } from "./adapter.ts";
import { type MonolithCli, command } from "./cli.ts";
import { monolithModels } from "./models.ts";
import { MONOLITH_DRIVER_KIND as driver, MonolithSettings } from "./settings.ts";

const displayName = "Monolith";
const decode = Schema.decodeSync(MonolithSettings);

type MonolithProbe = ProviderProbeResult & { readonly metadata?: string };

const probe = Effect.fn("Monolith.probe")(function* (
  cli: MonolithCli,
): Effect.fn.Return<MonolithProbe, never, ChildProcessSpawner.ChildProcessSpawner> {
  const launch = yield* command({ ...cli, env: providerProbeEnvironment(cli.env) });
  const result = yield* spawnAndCollect(cli.binaryPath, launch).pipe(
    Effect.timeout(resolveProviderProbeTimeoutMs(driver, DEFAULT_TIMEOUT_MS, cli.env)),
    Effect.result,
  );
  const auth = { status: "unknown" } as const;
  if (result._tag === "Failure") {
    return {
      installed: !isCommandMissingCause(result.failure),
      version: null,
      status: "error",
      auth,
      message: "Could not run Monolith. Check the CLI path and that Node.js 24 is on PATH.",
    };
  }
  const { stdout, code } = result.success;
  const [, metadata, version] =
    stdout.trim().match(/^(?:m4-models (.+)\r?\n)?v?(\d+\.\d+\.\d+(?:-[\w.-]+)?)$/u) ?? [];
  if (code !== 0 || !version) {
    return {
      installed: false,
      version: null,
      status: "error",
      auth,
      message: "Set Binary path to the Monolith CLI .mjs file or the monolith command.",
    };
  }
  return { installed: true, version, status: "ready", auth, ...(metadata && { metadata }) };
});

export type MonolithDriverEnv =
  | ProviderHost.ProviderHost
  | IdAllocator.IdAllocatorV2
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner;

export const MonolithDriver: ProviderDriver<MonolithSettings, MonolithDriverEnv> = {
  driverKind: driver,
  metadata: { displayName },
  configSchema: MonolithSettings,
  defaultConfig: () => decode({}),
  create: Effect.fn("MonolithDriver.create")(function* (input) {
    const { instanceId, enabled, config, accentColor } = input;
    const host = yield* ProviderHost.ProviderHost;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const path = yield* Path.Path;
    const home = yield* HostProcess.HomeDirectory;
    const environment = yield* HostProcess.Environment;
    const env = yield* mergeProviderInstanceEnvironment(
      input.environment,
      Object.fromEntries(
        Object.entries(environment).filter(
          ([key]) => key.toUpperCase() !== "MONOLITH_SERVER_PASSWORD",
        ),
      ),
    );
    const binary = expandHomePath(config.binaryPath, home);
    const dataDir = config.homePath.trim() || env.MONOLITH_DATA_DIR;
    const cli: MonolithCli = {
      binaryPath:
        /\.mjs$/iu.test(binary) || /[\\/]/u.test(binary)
          ? path.resolve(host.paths.cwd, binary)
          : binary,
      env: dataDir
        ? { ...env, MONOLITH_DATA_DIR: path.resolve(host.paths.cwd, expandHomePath(dataDir, home)) }
        : env,
    };
    const continuationIdentity = defaultProviderContinuationIdentity({
      instanceId,
      driverKind: driver,
    });
    const stamp = withInstanceIdentity({
      instanceId,
      driverKind: driver,
      displayName: input.displayName,
      accentColor,
      continuationGroupKey: continuationIdentity.continuationKey,
    });
    const status = (result: MonolithProbe) =>
      Effect.map(DateTime.now, (now) =>
        stamp({
          ...buildServerProvider({
            driver,
            enabled,
            models: monolithModels(config.customModels, result.metadata),
            checkedAt: DateTime.formatIso(now),
            probe: result,
            presentation: {
              displayName,
              supportedRuntimeModes: ["full-access"],
              showInteractionModeToggle: false,
              supportsConversationRollback: false,
              reportsContextWindow: false,
            },
          }),
          supportsTextGeneration: false,
        }),
      );
    const initial = status({
      installed: enabled,
      version: null,
      status: "warning",
      auth: { status: "unknown" },
    });
    const snapshot = yield* makeManagedServerProvider({
      resolveMaintenance: () =>
        Effect.succeed({ provider: driver, packageName: null, update: null }),
      getSettings: Effect.succeed(config),
      streamSettings: Stream.empty,
      haveSettingsChanged: () => false,
      initialSnapshot: () => initial,
      checkProvider: enabled
        ? probe(cli).pipe(
            Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
            Effect.flatMap(status),
          )
        : initial,
    }).pipe(
      Effect.mapError(
        (cause) =>
          new ProviderDriverError({
            driver,
            instanceId,
            detail: "Could not initialize Monolith status.",
            cause,
          }),
      ),
    );
    return {
      instanceId,
      driverKind: driver,
      displayName: input.displayName,
      accentColor,
      enabled,
      continuationIdentity,
      snapshot,
      orchestrationAdapter: yield* makeAdapter(instanceId, cli),
      // Every print invocation creates a saved conversation and can run the user's enabled skills.
      textGeneration: fromRunner("Monolith", ({ operation }) =>
        Effect.fail(
          new TextGenerationError({
            operation,
            detail: "Monolith does not support background text generation.",
          }),
        ),
      ),
    };
  }),
};
