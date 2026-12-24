// Monolith alpha.53 supports /reasoning in its TUI but has no corresponding
// print flag. Use the same conversation API after --model has been resolved.
const selectEffort = `
  const reasoningLevel = process.env.M4_MONOLITH_EFFORT;
  delete process.env.M4_MONOLITH_EFFORT;
  if (reasoningLevel) {
    const selection = await client.call("conversations.get", { id: conv.id });
    const caps = harness.providers.modelCapabilities(selection.providerId, selection.model);
    if (selectableLevels(caps).includes(reasoningLevel)) {
      await client.call("conversations.update", { id: conv.id, patch: { reasoningLevel } });
    }
  }
`;

// --version returns before Monolith starts its engine. Use the bundle's own
// profile resolution and level filtering without running migrations or hooks.
const readCatalog = String.raw`
  try {
    const { DatabaseSync } = await import("node:sqlite");
    const { dir } = resolveDataDir({ explicit: values["data-dir"], exeDir: null });
    const db = new DatabaseSync(dataLayout(dir).database, { readOnly: true });
    try {
      const models = db.prepare(
        "SELECT p.id AS providerId, p.name AS connection, m.model_id AS model, m.capabilities_json AS caps " +
        "FROM providers p JOIN provider_models m ON m.provider_id = p.id " +
        "WHERE p.enabled AND m.enabled ORDER BY p.sort_order, p.id, m.sort_order, m.model_id"
      ).all();
      const chat = json(db.prepare("SELECT value_json FROM settings WHERE key='chat'").get()?.value_json, {});
      const last = chat.rememberLastModel !== false
        ? json(db.prepare("SELECT value_json FROM app_state WHERE key='lastModel'").get()?.value_json, null)
        : null;
      const selected = last && models.find(m => m.providerId === last.providerId && m.model === last.model);
      const current = selected ?? models.find(m => m.providerId === chat.defaultProviderId && m.model === chat.defaultModel);
      const effort = (selected ? last.reasoningLevel : chat.defaultReasoningLevel) ?? "auto";
      const entries = models.map(({ connection, model, caps }) => ({
        connection, model, levels: selectableLevels(cleanCapabilities(json(caps, {})))
      }));
      const catalog = { entries, current: models.indexOf(current), effort };
      await new Promise(done => process.stdout.write("m4-models " + JSON.stringify(catalog) + "\n", done));
    } finally {
      db.close();
    }
  } catch {
    // An unconfigured or unavailable profile must still report the CLI version.
  }
`;

// Scope the in-memory change to the CLI entry point. Leave unfamiliar bundles
// alone so their --version check and ordinary print turns still work.
function preload(probe: boolean) {
  const script = `
    import { realpathSync } from "node:fs";
    import { registerHooks } from "node:module";
    import { isAbsolute } from "node:path";
    import { pathToFileURL } from "node:url";
    import { isMainThread } from "node:worker_threads";

    const option = "--import=" + import.meta.url;
    if (process.env.NODE_OPTIONS?.endsWith(option)) {
      process.env.NODE_OPTIONS = process.env.NODE_OPTIONS.slice(0, -option.length).trimEnd();
    }
    if (isMainThread && isAbsolute(process.argv[1] ?? "")) {
      const entry = pathToFileURL(realpathSync(process.argv[1])).href;
      const hook = registerHooks({
        load(url, context, next) {
          const result = next(url, context);
          if (url !== entry || result.format !== "module") return result;
          hook.deregister();
          const source = Buffer.from(result.source).toString();
          const version = "if (values.version) {";
          const send = 'const sent = await client.call("chat.send", { conversationId: conv.id,';
          if (!source.includes("// Monolith Harness CLI ") ||
              !source.includes("async function printMode(harness, client,") ||
              !source.includes(version) || !source.includes(send)) return result;
          const fragment = ${JSON.stringify(probe ? readCatalog : selectEffort)};
          if (${probe}) return { ...result, source: source.replace(version, version + fragment) };
          // Smart auto emits a streaming message.updated when it decides the level.
          // Resolving on that update gives exit code 1 even when generation succeeds.
          const updated = source.replace(send, fragment + send).replace(
            "if (message.id !== assistantId) return;",
            'if (message.id !== assistantId || message.status === "streaming") return;'
          );
          return { ...result, source: updated };
        }
      });
    }
  `;
  return `--import=data:text/javascript;base64,${Buffer.from(script).toString("base64")}`;
}

export const catalogPreload = preload(true);
export const printPreload = preload(false);
