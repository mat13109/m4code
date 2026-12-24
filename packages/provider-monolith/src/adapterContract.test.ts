import { assert, it } from "@effect/vitest";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as AdapterContract from "@t3tools/provider-testing/adapterContract";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { makeAdapter } from "./adapter.ts";
import { MONOLITH_DRIVER_KIND } from "./settings.ts";

const fixture = Effect.fn("MonolithContract.fixture")(function* (
  { cwd }: AdapterContract.ContractContext,
  body: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const binaryPath = path.join(cwd, "Monolith CLI.mjs");
  yield* fs.writeFileString(
    binaryPath,
    `
    import { readFileSync } from "node:fs";
    const text = readFileSync(0, "utf8");
    const args = process.argv.slice(2);
    if (args[0] !== "-p" || args[1] !== "-" || !text) process.exit(2);
    ${body}
  `,
  );
  const adapter = yield* makeAdapter(ProviderInstanceId.make("monolith-contract"), {
    binaryPath,
    env: yield* HostProcess.Environment,
  });
  return { adapter, openOptions: { runtimeMode: "full-access" as const } };
});

const basic = (ctx: AdapterContract.ContractContext) =>
  fixture(
    ctx,
    `
    if (args.length !== 2) process.exit(3);
    process.stdout.write("Réponse courte.\\n");
  `,
  );

AdapterContract.suite("Monolith", {
  driver: MONOLITH_DRIVER_KIND,
  defaultModel: "default",
  liveClock: true,
  idle: basic,
  basicTurn: basic,
  multiTurn: Effect.fn("MonolithContract.multiTurn")(function* (ctx) {
    const { adapter } = yield* fixture(
      ctx,
      `
      if (args.length !== 3 || args[2] !== "--model=Local/model/test") process.exit(4);
      process.stdout.write(text + "\\n");
    `,
    );
    return {
      adapter,
      openOptions: { runtimeMode: "full-access" as const, model: "Local/model/test" },
      secondPrompt: "--help\nSecond line",
      verify: (harness: AdapterHarness.AdapterHarness) =>
        Effect.sync(() => {
          assert.include(harness.assistantText(), "--help\nSecond line");
        }),
    };
  }),
  interruptTurn: (ctx) =>
    fixture(ctx, 'process.stdout.write("working"); setInterval(() => {}, 60000);'),
  runtimeRequest: { unsupported: "The CLI denies interactive approvals in print mode." },
  turnFailure: (ctx) =>
    fixture(ctx, 'process.stderr.write("No connection configured."); process.exit(1);'),
  usageLimitFailure: (ctx) =>
    fixture(ctx, 'process.stderr.write("Limite de débit atteinte"); process.exit(1);'),
  transportCrashMidTurn: Effect.fn("MonolithContract.crash")(function* (ctx) {
    const { adapter } = yield* fixture(ctx, 'process.stdout.write("partial"); process.exit(2);');
    return {
      adapter,
      openOptions: { runtimeMode: "full-access" as const },
      triggerCrash: Effect.void,
    };
  }),
  hungOpen: { unsupported: "The CLI starts at turn start, with no session handshake." },
});

it.effect("refuses supervised turns and attachments before launching the CLI", () =>
  Effect.gen(function* () {
    const adapter = yield* makeAdapter(ProviderInstanceId.make("monolith"), {
      binaryPath: "unused-monolith-command",
      env: {},
    });
    const harness = yield* AdapterHarness.open(adapter, { model: "default" });
    const thread = yield* harness.ensureThread();
    const supervised = yield* thread.turn("Requires supervision");
    assert.equal(supervised.terminal.failure?.class, "permission_error");
    const capped = yield* thread.turn("Managed session", {
      runtimePolicy: { runtimeMode: "full-access", maxRuntimeMode: "approval-required" },
    });
    assert.equal(capped.terminal.failure?.class, "permission_error");
    const image = yield* thread.turn("Describe this image", {
      runtimePolicy: { runtimeMode: "full-access" },
      attachments: [
        { type: "image", id: "image", name: "test.png", mimeType: "image/png", sizeBytes: 42 },
      ],
    });
    assert.equal(image.terminal.failure?.class, "validation_error");
  }).pipe(Effect.scoped, Effect.provide(AdapterHarness.testLayer())),
);
