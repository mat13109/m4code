// oxlint-disable effecttsgo/node-builtin-import -- Runs synchronously before Electron opens a profile or Node enables its compile cache.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import { app } from "electron";
import { allowPortableRequest, restrictPortableSockets } from "@t3tools/shared/portableNetwork";

const data = NodePath.join(NodePath.dirname(process.execPath), "data");
const priorProfile = NodePath.join(data, "t3code-v2");
const profile = NodeFS.existsSync(priorProfile) ? priorProfile : NodePath.join(data, "m4code-v2");
const temp = NodePath.join(data, "tmp");
const logs = NodePath.join(data, "userdata", "logs");
const dumps = NodePath.join(data, "crashes");

// A broken portable folder must stop startup, never open an installed profile.
for (const path of [data, profile, temp, logs, dumps]) {
  NodeFS.mkdirSync(path, { recursive: true });
  NodeFS.accessSync(path, NodeFS.constants.W_OK);
}
app.setPath("appData", data);
app.setPath("userData", profile);
app.setPath("sessionData", profile);
app.setPath("temp", temp);
app.setPath("crashDumps", dumps);
app.setAppLogsPath(logs);

for (const name of Object.keys(process.env)) {
  if (/^(T3CODE_|OTEL_|VITE_DEV_SERVER_URL$|NODE_OPTIONS$|NODE_COMPILE_CACHE$)/i.test(name))
    delete process.env[name];
}
Object.assign(process.env, {
  T3CODE_PORTABLE: "1",
  T3CODE_HOME: data,
  T3CODE_TELEMETRY_ENABLED: "false",
  DO_NOT_TRACK: "1",
  T3CODE_OTEL_SDK_DISABLED: "true",
  OTEL_SDK_DISABLED: "true",
  T3CODE_DISABLE_AUTO_UPDATE: "true",
  NODE_USE_ENV_PROXY: "0",
  TEMP: temp,
  TMP: temp,
  GIT_ALLOW_PROTOCOL: "file",
});

restrictPortableSockets();
for (const flag of [
  "disable-background-networking",
  "disable-component-update",
  "disable-domain-reliability",
  "disable-quic",
  "no-proxy-server",
])
  app.commandLine.appendSwitch(flag);
app.commandLine.appendSwitch("force-webrtc-ip-handling-policy", "disable_non_proxied_udp");
app.commandLine.appendSwitch(
  "host-resolver-rules",
  "MAP localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE [::1]",
);
app.on("session-created", (session) => {
  session.setSpellCheckerEnabled(false);
  session.webRequest.onBeforeRequest(({ url, resourceType }, callback) => {
    callback({ cancel: !allowPortableRequest(url, resourceType) });
  });
});

require("./boot.cjs");
