import { defaultInstanceIdForDriver } from "@t3tools/contracts/providerInstance";
import { settingsSecretLiteral } from "@t3tools/contracts/settingsSecretValue";
import { AcpRegistrySettings } from "@t3tools/provider-acp-registry/settings";
import {
  createAcpProviderInstance,
  type AcpRegistryDriverEnv,
} from "@t3tools/provider-acp-registry/server/driver";
import type { ProviderDriver } from "@t3tools/provider-core/server/driver";
import { expandHomePath } from "@t3tools/provider-core/server/pathExpansion";
import * as ProviderHost from "@t3tools/provider-core/server/ProviderHost";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { DEEPSEEK_DRIVER, DEEPSEEK_LABEL, DeepSeekSettings } from "./settings.ts";

const decodeSettings = Schema.decodeSync(DeepSeekSettings);
const localAcp = Schema.decodeSync(AcpRegistrySettings)({
  source: "local",
  commandArgs: ["--profile", "acp"],
});
const profileVariables = new Set([
  "DEEPSEEK_API_KEY",
  "DEEPSEEK_BASE_URL",
  "DEEPSEEK_SEARCH_BASE_URL",
  "DSH_HOME",
]);

export const DeepSeekDriver: ProviderDriver<DeepSeekSettings, AcpRegistryDriverEnv> = {
  driverKind: DEEPSEEK_DRIVER,
  metadata: { displayName: DEEPSEEK_LABEL, supportsMultipleInstances: true },
  configSchema: DeepSeekSettings,
  defaultConfig: () => decodeSettings({}),
  create: Effect.fn("DeepSeekDriver.create")(function* (input) {
    const { config, instanceId } = input;
    const windows = (yield* HostProcess.Platform) === "win32";
    const variableName = (name: string) => (windows ? name.toUpperCase() : name);
    const hostEnvironment = { ...(yield* HostProcess.Environment) };
    for (const name of Object.keys(hostEnvironment)) {
      if (profileVariables.has(variableName(name))) delete hostEnvironment[name];
    }
    const apiKey = settingsSecretLiteral(config.apiKey).trim();
    const environment = [...input.environment];
    if (apiKey) environment.push({ name: "DEEPSEEK_API_KEY", value: apiKey, sensitive: true });
    const configured = (key: string) =>
      environment.findLast(({ name }) => variableName(name) === key)?.value.trim();

    // dsh gives its stored credentials precedence over environment keys. Keep keyed and
    // additional instances out of the default profile unless the user chose a home.
    if (
      (instanceId !== defaultInstanceIdForDriver(DEEPSEEK_DRIVER) ||
        configured("DEEPSEEK_API_KEY")) &&
      !configured("DSH_HOME")
    ) {
      const host = yield* ProviderHost.ProviderHost;
      const path = yield* Path.Path;
      environment.push({
        name: "DSH_HOME",
        value: path.join(host.paths.stateDir, "deepseek", instanceId),
        sensitive: false,
      });
    }
    return yield* createAcpProviderInstance({
      ...input,
      driverKind: DEEPSEEK_DRIVER,
      documentationUrl: "https://github.com/deepseek-ai/deepseek-harness",
      environment,
      config: {
        ...localAcp,
        enabled: input.enabled,
        commandPath: expandHomePath(config.binaryPath, yield* HostProcess.HomeDirectory),
        customModels: config.customModels,
      },
    }).pipe(Effect.provideService(HostProcess.Environment, hostEnvironment));
  }),
};
