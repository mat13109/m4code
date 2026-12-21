import { assert, it } from "@effect/vitest";
import {
  WINDOWS_POLICY_GROUPS,
  WINDOWS_POLICY_LISTS,
  WINDOWS_POLICY_VALUES,
} from "@t3tools/shared/managedPolicyFile";

import { windowsAdmx } from "./policyTemplates.ts";

it("offers Group Policy controls for active registry values only", () => {
  const admx = windowsAdmx();
  for (const name of Object.keys(WINDOWS_POLICY_VALUES)) {
    const attribute = `valueName="${name}"`;
    if (name === "Connect") assert.notInclude(admx, attribute);
    else assert.include(admx, attribute);
  }
  for (const key of Object.keys(WINDOWS_POLICY_LISTS)) {
    assert.include(admx, `key="SOFTWARE\\Policies\\T3Tools\\T3Code\\${key}"`);
  }
  for (const name of Object.keys(WINDOWS_POLICY_GROUPS)) {
    assert.include(admx, `valueName="${name}"`);
  }
});

// Shipped Group Policy registry keys: renaming or removing one breaks deployed GPOs.
it("keeps shipped Windows Group Policy registry names intact", () => {
  assert.includeMembers(Object.keys(WINDOWS_POLICY_VALUES), [
    "Organization",
    "SupportUrl",
    "Settings",
    "MaxRuntimeMode",
    "Connect",
    "WebhookTasks",
    "Telemetry",
    "BrowserCookieImport",
    "PreviewTunnel",
    "WorktreeLayoutCommands",
    "LinkedEnvironments",
    "ProviderInstances",
    "UpdatesMode",
    "UpdatesFeedUrl",
    "AllowNightly",
  ]);
  assert.includeMembers(Object.keys(WINDOWS_POLICY_LISTS), ["Clients", "AllowedDrivers"]);
  assert.includeMembers(Object.keys(WINDOWS_POLICY_GROUPS), [
    "Clients",
    "AllowedDrivers",
    "Updates",
  ]);
});
