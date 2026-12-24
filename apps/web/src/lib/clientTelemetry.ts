import type { TelemetryTier } from "@t3tools/contracts/settings";

let clientTelemetryTier: TelemetryTier | null = null;

export function setClientTelemetryTier(tier: TelemetryTier | null): void {
  clientTelemetryTier = tier;
}

export const getClientTelemetryTier = () => clientTelemetryTier;

// The settings store imports the connection modules, so it registers its reader here instead.
let readClientLabs: () => ReadonlyArray<string> = () => [];
export function setClientLabsReader(read: () => ReadonlyArray<string>): void {
  readClientLabs = read;
}
/** Names of the Labs toggles that are on in this browser, sent to hosts at Full only. */
export const getClientLabs = () => (clientTelemetryTier === "full" ? readClientLabs() : []);
