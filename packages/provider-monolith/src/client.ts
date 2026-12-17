import { defineProviderClient } from "@t3tools/provider-core/client";
import { MONOLITH_DRIVER_KIND, MonolithSettings } from "./settings.ts";

export const monolithClient = defineProviderClient({
  driverKind: MONOLITH_DRIVER_KIND,
  label: "Monolith",
  settingsSchema: MonolithSettings,
  // Monolith Harness CLI mark, adapted from github.com/loicdelaunay/Monolith (MIT).
  icon: {
    viewBox: "0 0 256 256",
    fill: { light: "#F68518", dark: "#F68518" },
    paths: [
      {
        d: "M56 0H200Q256 0 256 56V200Q256 256 200 256H56Q0 256 0 200V56Q0 0 56 0Z",
        fill: { light: "#15161A", dark: "#15161A" },
      },
      {
        d: "M87 54Q87 49 92 46L106 37Q111 34 116 37L164 64Q169 67 169 73V117L131 89V221H94Q87 221 87 214Z",
        fill: { light: "#EDF0F4", dark: "#EDF0F4" },
      },
      {
        d: "M145 107L166 123Q169 125 169 130V214Q169 221 162 221H145Z",
        gradient: {
          x1: 145,
          y1: 107,
          x2: 169,
          y2: 221,
          stops: [
            { offset: 0, color: "#FFBD31" },
            { offset: 1, color: "#F86B06" },
          ],
        },
      },
    ],
  },
});
