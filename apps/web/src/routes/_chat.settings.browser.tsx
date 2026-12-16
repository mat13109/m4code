import { isPortable } from "~/env";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BrowserSettingsPanel } from "../components/settings/IntegrationsSettings";

export const Route = createFileRoute("/_chat/settings/browser")({
  beforeLoad: () => {
    if (isPortable) throw redirect({ to: "/settings/general" });
  },
  component: BrowserSettingsPanel,
});
