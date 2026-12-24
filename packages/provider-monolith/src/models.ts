import { TrimmedNonEmptyString } from "@t3tools/contracts/baseSchemas";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import {
  buildSelectOptionDescriptor,
  providerModelsFromSettings,
} from "@t3tools/provider-core/server/snapshotProbe";
import { createModelCapabilities } from "@t3tools/shared/model";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { MonolithSettings } from "./settings.ts";

const Catalog = Schema.Struct({
  entries: Schema.Array(
    Schema.Struct({
      connection: Schema.String,
      model: Schema.String,
      levels: Schema.Array(TrimmedNonEmptyString),
    }),
  ),
  current: Schema.Int,
  effort: Schema.String,
});
const decodeCatalog = Schema.decodeOption(Schema.fromJsonString(Catalog));

function levelLabel(level: string) {
  if (level === "smart") return "Smart auto";
  if (level === "xhigh") return "Extra High";
  return level.charAt(0).toUpperCase() + level.slice(1);
}

function modelEntry({ entries, current }: typeof Catalog.Type, slug: string) {
  if (slug.toLowerCase() === "default") return entries[current];
  // The CLI treats the first segment as a connection only if it matches a name.
  const slash = slug.indexOf("/");
  if (slash > 0) {
    const name = slug.slice(0, slash).toLowerCase();
    const connection = entries.find((entry) => entry.connection.toLowerCase() === name)?.connection;
    if (connection) {
      const model = slug.slice(slash + 1);
      return entries.find((entry) => entry.connection === connection && entry.model === model);
    }
  }
  return entries.find((entry) => entry.model === slug);
}

export function monolithModels(
  customModels: MonolithSettings["customModels"],
  metadata?: string,
): ReadonlyArray<ServerProviderModel> {
  const models = providerModelsFromSettings(
    [{ slug: "default", name: "Default", isCustom: false, isDefault: true, capabilities: null }],
    customModels,
    null,
  );
  const catalog = metadata ? Option.getOrUndefined(decodeCatalog(metadata)) : undefined;
  if (!catalog) return models;
  return models.map((model) => {
    const entry = modelEntry(catalog, model.slug);
    if (!entry || entry.levels.length < 2) return model;
    const selected = entry.levels.includes(catalog.effort) ? catalog.effort : "auto";
    const reasoning = buildSelectOptionDescriptor({
      id: "reasoningEffort",
      label: "Reasoning",
      options: entry.levels.map((level) => ({
        value: level,
        label: levelLabel(level),
        isDefault: level === selected,
      })),
    });
    const otherOptions =
      model.capabilities?.optionDescriptors?.filter((option) => option.id !== reasoning.id) ?? [];
    return {
      ...model,
      capabilities: createModelCapabilities({ optionDescriptors: [reasoning, ...otherOptions] }),
    };
  });
}
