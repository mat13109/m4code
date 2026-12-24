import { useAtomValue } from "@effect/atom-react";
import * as Atom from "effect/reactivity/Atom";
import { Platform } from "nitro-ui-core";
import { type FontAsset, setDefaultTextFonts } from "nitro-ui-renderer";

import jetBrainsMonoRegular from "@expo-google-fonts/jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf";
import jetBrainsMonoMedium from "@expo-google-fonts/jetbrains-mono/500Medium/JetBrainsMono_500Medium.ttf";
import jetBrainsMonoBold from "@expo-google-fonts/jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf";
import dmSansRegular from "../assets/fonts/DMSans_400Regular.ttf";
import dmSansMedium from "../assets/fonts/DMSans_500Medium.ttf";
import dmSansBold from "../assets/fonts/DMSans_700Bold.ttf";
import mesloRegular from "../assets/fonts/MesloLGS-NF-Regular.ttf";
import { t3Platform } from "../platform/native.ts";
import { preferencesAtom } from "../state/preferences.ts";
import { appAtomRegistry } from "../state/registry.ts";
import {
  resolveAppearance,
  type MobileFontId,
  type MobileMonoFontId,
  type ResolvedAppearance,
} from "../state/preferences.logic.ts";

export interface UiFontAssets {
  readonly regular: FontAsset | undefined;
  readonly medium: FontAsset | undefined;
  readonly bold: FontAsset | undefined;
}

export interface NativeFontNames {
  readonly regular: string;
  readonly medium: string;
  readonly bold: string;
}

const SYSTEM_UI_NAME = Platform.OS === "ios" ? "System" : "sans-serif";
const SYSTEM_MONO_NAME = Platform.OS === "ios" ? "ui-monospace" : "monospace";

export const UI_FONT_ASSETS: Readonly<Record<MobileFontId, UiFontAssets>> = {
  "jetbrains-mono": {
    regular: jetBrainsMonoRegular,
    medium: jetBrainsMonoMedium,
    bold: jetBrainsMonoBold,
  },
  system: { regular: undefined, medium: undefined, bold: undefined },
  "dm-sans": { regular: dmSansRegular, medium: dmSansMedium, bold: dmSansBold },
};

export const MONO_FONT_ASSETS: Readonly<Record<MobileMonoFontId, FontAsset | undefined>> = {
  "jetbrains-mono": jetBrainsMonoRegular,
  system: undefined,
  meslo: mesloRegular,
};

// Android loads bundled faces by asset id. CoreText looks them up by PostScript name.
function nativeFontName(asset: FontAsset, postScriptName: string) {
  return Platform.OS === "android" ? asset : postScriptName;
}

export const NATIVE_UI_FONT_NAMES: Readonly<Record<MobileFontId, NativeFontNames>> = {
  "jetbrains-mono": {
    regular: nativeFontName(jetBrainsMonoRegular, "JetBrainsMono-Regular"),
    medium: nativeFontName(jetBrainsMonoMedium, "JetBrainsMono-Medium"),
    bold: nativeFontName(jetBrainsMonoBold, "JetBrainsMono-Bold"),
  },
  system: { regular: SYSTEM_UI_NAME, medium: SYSTEM_UI_NAME, bold: SYSTEM_UI_NAME },
  "dm-sans": {
    regular: nativeFontName(dmSansRegular, "DMSans-Regular"),
    medium: nativeFontName(dmSansMedium, "DMSans-Medium"),
    bold: nativeFontName(dmSansBold, "DMSans-Bold"),
  },
};

export const NATIVE_MONO_FONT_NAMES: Readonly<Record<MobileMonoFontId, string>> = {
  "jetbrains-mono": NATIVE_UI_FONT_NAMES["jetbrains-mono"].regular,
  system: SYSTEM_MONO_NAME,
  meslo: nativeFontName(mesloRegular, "MesloLGS-NF-Regular"),
};

const registeredAssets = new Set<string>();

function registerAssetOnce(asset: FontAsset | undefined): void {
  if (asset === undefined || registeredAssets.has(asset)) return;
  registeredAssets.add(asset);
  try {
    t3Platform().registerFontAsset(asset);
  } catch {
    // Non-fatal: system font fallback remains available.
  }
}

/** Lazily registers bundled custom fonts with CoreText so native markdown/diff/terminal views resolve them. */
export function ensureFontsRegistered(fontId: MobileFontId, monoFontId: MobileMonoFontId): void {
  const ui = UI_FONT_ASSETS[fontId];
  registerAssetOnce(ui.regular);
  registerAssetOnce(ui.medium);
  registerAssetOnce(ui.bold);
  registerAssetOnce(MONO_FONT_ASSETS[monoFontId]);
}

export interface AppearanceTypography {
  readonly appearance: ResolvedAppearance;
  readonly fontId: MobileFontId;
  readonly monoFontId: MobileMonoFontId;
  readonly uiFonts: UiFontAssets;
  readonly monoFont: FontAsset | undefined;
  readonly nativeUiFonts: NativeFontNames;
  readonly nativeMonoFont: string;
  /** Compact cache key for native style JSON memos. */
  readonly key: string;
}

/**
 * Selector-scoped atom for typography/code/terminal appearance so toggling unrelated preferences
 * (like working shelf or connection traces) never re-renders open threads, markdown, or diffs.
 */
export const appearanceTypographyAtom = Atom.make((get): AppearanceTypography => {
  const preferences = get(preferencesAtom);
  const appearance = resolveAppearance(preferences);
  const { fontId, monoFontId } = preferences;
  ensureFontsRegistered(fontId, monoFontId);
  const key = `${appearance.baseFontSize}:${appearance.codeFontSize}:${appearance.terminalFontSize}:${appearance.isCodeFontSizeCustom ? 1 : 0}${appearance.isTerminalFontSizeCustom ? 1 : 0}:${appearance.codeWordBreak ? 1 : 0}:${fontId}:${monoFontId}`;
  return {
    appearance,
    fontId,
    monoFontId,
    uiFonts: UI_FONT_ASSETS[fontId],
    monoFont: MONO_FONT_ASSETS[monoFontId],
    nativeUiFonts: NATIVE_UI_FONT_NAMES[fontId],
    nativeMonoFont: NATIVE_MONO_FONT_NAMES[monoFontId],
    key,
  };
}).pipe(
  Atom.withEquality(
    (left: AppearanceTypography, right: AppearanceTypography) => left.key === right.key,
  ),
  Atom.withLabel("nitro:appearance-typography"),
);

// Every Text without its own `font` takes the app font, like apps/mobile's AppText. Runs before
// the first render, then again when the saved preference loads or changes.
appAtomRegistry.subscribe(
  appearanceTypographyAtom,
  (typography) => setDefaultTextFonts(typography.uiFonts),
  { immediate: true },
);

export function useAppearanceTypography(): AppearanceTypography {
  return useAtomValue(appearanceTypographyAtom);
}
