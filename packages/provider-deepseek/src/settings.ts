import {
  CustomModelSetting,
  makeBinaryPathSetting,
  makeProviderSettingsSchema,
  ProviderDriverKind,
  secretSetting,
  SettingsSecretValue,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export const DEEPSEEK_DRIVER = ProviderDriverKind.make("deepseek");
export const DEEPSEEK_LABEL = "DeepSeek Harness";

export const DeepSeekSettings = makeProviderSettingsSchema(
  {
    enabled: Schema.Boolean.pipe(
      Schema.withDecodingDefault(Effect.succeed(false)),
      Schema.annotateKey({ providerSettingsForm: { hidden: true } }),
    ),
    binaryPath: makeBinaryPathSetting("dsh").pipe(
      Schema.annotateKey({
        title: "Binary path",
        description:
          "Install DeepSeek Harness on this environment with npm install -g @deepseek-ai/dsh.",
        providerSettingsForm: { placeholder: "dsh", clearWhenEmpty: "omit" },
      }),
    ),
    apiKey: SettingsSecretValue.pipe(
      secretSetting,
      Schema.withDecodingDefault(Effect.succeed("")),
      Schema.annotateKey({
        title: "API key",
        description: "Leave blank to use credentials saved in DeepSeek Harness.",
        providerSettingsForm: {
          control: "password",
          clearWhenEmpty: "omit",
          descriptionLink: {
            label: "Create an API key",
            href: "https://platform.deepseek.com/api_keys",
          },
        },
      }),
    ),
    customModels: Schema.Array(CustomModelSetting).pipe(
      Schema.withDecodingDefault(Effect.succeed([])),
      Schema.annotateKey({ providerSettingsForm: { hidden: true } }),
    ),
  },
  { order: ["binaryPath", "apiKey"] },
);
export type DeepSeekSettings = typeof DeepSeekSettings.Type;
