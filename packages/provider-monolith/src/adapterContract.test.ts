import * as NodeSqlite from "node:sqlite";
import { assert, it } from "@effect/vitest";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as AdapterContract from "@t3tools/provider-testing/adapterContract";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { makeAdapter } from "./adapter.ts";
import { MonolithDriver } from "./server.ts";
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

it.live("offers profile levels and applies the turn's choice before print mode sends", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const homePath = yield* fs.makeTempDirectoryScoped();
    const binaryPath = path.join(homePath, "Monolith CLI.mjs");
    const db = new NodeSqlite.DatabaseSync(path.join(homePath, "monolith.sqlite"));
    try {
      db.exec(`
        CREATE VIEW providers AS SELECT 1 id, 'Local' name, 1 enabled, 0 sort_order;
        CREATE VIEW provider_models AS SELECT 1 provider_id, 'model/test' model_id, 1 enabled,
          0 sort_order, '{"levels":["auto","smart","low","high"]}' capabilities_json;
        CREATE VIEW settings AS SELECT 'chat' key, '{"defaultReasoningLevel":"auto"}' value_json;
        CREATE VIEW app_state AS SELECT 'lastModel' key,
          '{"providerId":1,"model":"model/test","reasoningLevel":"low"}' value_json;
      `);
    } finally {
      db.close();
    }

    // Reduced alpha.53 entry points. Smart auto reports an intermediate
    // message.updated before the final answer.
    yield* fs.writeFileString(
      binaryPath,
      `
      // Monolith Harness CLI 3.0.0-alpha.53
      import { join } from "node:path";
      import { readFileSync } from "node:fs";
      const values = { version: process.argv[2] === "--version" };
      const resolveDataDir = () => ({ dir: process.env.MONOLITH_DATA_DIR });
      const dataLayout = dir => ({ database: join(dir, "monolith.sqlite") });
      const json = JSON.parse, cleanCapabilities = caps => caps, selectableLevels = caps => caps.levels;
      async function printMode(harness, client, text) {
        const conv = { id: 1 };
        const assistantId = 2;
        function updated(message) {
          if (message.id !== assistantId) return;
          if (message.status !== "complete") process.exitCode = 1;
        }
        const sent = await client.call("chat.send", { conversationId: conv.id, input: { text } });
        if (sent.startsWith("smart ")) updated({ id: 2, status: "streaming" });
        updated({ id: 2, status: "complete" });
        console.log(sent);
      }
      if (values.version) {
        console.log("3.0.0-alpha.53");
      } else {
        const conversation = { providerId: 1, model: "model/test", reasoningLevel: "low" };
        await printMode({ providers: { modelCapabilities: () => ({ levels: ["auto", "smart", "low", "high"] }) } }, {
          call(method, params) {
            if (method === "conversations.get") return conversation;
            if (method === "conversations.update") Object.assign(conversation, params.patch);
            if (method === "chat.send") return conversation.reasoningLevel + " " + params.input.text;
          }
        }, readFileSync(0, "utf8"));
      }
    `,
    );
    const instanceId = ProviderInstanceId.make("monolith-profile");
    const provider = yield* MonolithDriver.create({
      instanceId,
      displayName: undefined,
      environment: [],
      enabled: true,
      config: {
        enabled: true,
        binaryPath,
        homePath,
        customModels: ["local/model/test", "Local/plain"],
      },
    });
    const snapshot = yield* provider.snapshot.refresh;
    assert.equal(snapshot.version, "3.0.0-alpha.53");
    const [defaultModel, custom, unknown] = snapshot.models;
    const effort = defaultModel?.capabilities?.optionDescriptors?.[0];
    if (effort?.type !== "select") return assert.fail("Missing reasoning selector");
    assert.deepEqual(
      effort.options.map((option) => option.id),
      ["auto", "smart", "low", "high"],
    );
    assert.equal(effort.currentValue, "low");
    assert.deepEqual(custom?.capabilities, defaultModel?.capabilities);
    assert.isNull(unknown?.capabilities);
    const harness = yield* AdapterHarness.open(provider.orchestrationAdapter, {
      model: "default",
      runtimeMode: "full-access",
    });
    const thread = yield* harness.ensureThread();
    const first = yield* thread.turn("first", {
      modelSelection: {
        instanceId,
        model: "local/model/test",
        options: [{ id: effort.id, value: "smart" }],
      },
    });
    assert.equal(first.terminal.status, "completed");
    yield* thread.turn("second");
    assert.equal(harness.assistantText(), "smart first\nlow second");
  }).pipe(Effect.scoped, Effect.provide(AdapterHarness.testLayer())),
);
