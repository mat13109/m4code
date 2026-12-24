import { CustomModelSetting } from "@t3tools/contracts/model";
import { makeBinaryPathSetting, makeProviderSettingsSchema } from "@t3tools/contracts/settings";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export const MONOLITH_DRIVER_KIND = ProviderDriverKind.make("monolith");

export const MonolithSettings = makeProviderSettingsSchema(
  {
    enabled: Schema.Boolean.pipe(
      Schema.withDecodingDefault(Effect.succeed(false)),
      Schema.annotateKey({ providerSettingsForm: { hidden: true } }),
    ),
    binaryPath: makeBinaryPathSetting("monolith").pipe(
      Schema.annotateKey({
        title: "Binary path",
        description:
          "Use the monolith command or the path to its .mjs file. Requires Node.js 24 and Full access.",
        providerSettingsForm: {
          placeholder: "monolith",
          descriptionLink: {
            label: "Monolith CLI",
            href: "https://github.com/loicdelaunay/Monolith/releases/latest",
          },
        },
      }),
    ),
    homePath: Schema.String.pipe(
      Schema.withDecodingDefault(Effect.succeed("")),
      Schema.annotateKey({
        title: "MONOLITH_DATA_DIR",
        description: "Optional folder with your Monolith connections, models and permissions.",
      }),
    ),
    customModels: Schema.Array(CustomModelSetting).pipe(
      Schema.withDecodingDefault(Effect.succeed([])),
      Schema.annotateKey({ providerSettingsForm: { hidden: true } }),
    ),
  },
  { order: ["binaryPath", "homePath"] },
);
export type MonolithSettings = typeof MonolithSettings.Type;
