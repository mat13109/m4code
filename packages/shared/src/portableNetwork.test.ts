import * as NodeEvents from "node:events";
import * as NodeNet from "node:net";
import { expect, it } from "vite-plus/test";

import { allowPortableRequest, restrictPortableSockets } from "./portableNetwork.ts";

it("allows only the app as a page and loopback as its network transport", () => {
  expect(allowPortableRequest("t3code://app/", "mainFrame")).toBe(true);
  expect(allowPortableRequest("ws://127.0.0.1:3773/ws", "webSocket")).toBe(true);
  expect(allowPortableRequest("http://[::1]:8000", "xhr")).toBe(true);
  expect(allowPortableRequest("http://localhost:8000", "mainFrame")).toBe(false);
  expect(allowPortableRequest("http://localhost:8000", "subFrame")).toBe(false);
  for (const url of [
    "https://localhost@blocked.invalid",
    "ws://localhost.blocked.invalid",
    "https://192.168.1.1",
    "http://[::ffff:192.168.1.1]",
    "file://host/share",
    "t3code://external/",
  ]) {
    expect(allowPortableRequest(url, "xhr")).toBe(false);
  }
});

it("allows web pages and their external resources only in the embedded browser", () => {
  for (const resource of ["mainFrame", "subFrame"]) {
    for (const url of [
      "http://localhost:3000",
      "http://127.0.0.1:8000",
      "https://[::1]:4000",
      "https://example.com",
      "http://192.168.1.1",
    ]) {
      expect(allowPortableRequest(url, resource)).toBe(false);
      expect(allowPortableRequest(url, resource, true)).toBe(true);
    }
    for (const url of [
      "file:///C:/test",
      "t3code://app/",
      "data:text/html,test",
      "wss://example.com",
    ]) {
      expect(allowPortableRequest(url, resource, true)).toBe(false);
    }
  }
  for (const [url, resource] of [
    ["https://cdn.example.com/script.js", "script"],
    ["https://api.example.com", "xhr"],
    ["wss://example.com", "webSocket"],
  ] as const) {
    expect(allowPortableRequest(url, resource)).toBe(false);
    expect(allowPortableRequest(url, resource, true)).toBe(true);
  }
});

it("blocks Node connections before DNS and pins localhost even with a custom resolver", async () => {
  const original = NodeNet.Socket.prototype.connect;
  await using server = NodeNet.createServer((socket) => socket.end());
  server.listen(0, "127.0.0.1");
  await NodeEvents.EventEmitter.once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test listener");
  let lookedUp = false;
  const lookup: NodeNet.LookupFunction = (_host, _options, callback) => {
    lookedUp = true;
    callback(null, "127.0.0.1", 4);
  };

  try {
    restrictPortableSockets();
    const blocked = NodeNet.connect({ host: "blocked.invalid", port: address.port, lookup });
    await expect(NodeEvents.EventEmitter.once(blocked, "connect")).rejects.toThrow(
      "only allows local connections",
    );
    await using local = NodeNet.connect({ host: "localhost", port: address.port, lookup });
    await NodeEvents.EventEmitter.once(local, "connect");
    expect(local.remoteAddress).toBe("127.0.0.1");
    expect(lookedUp).toBe(false);
  } finally {
    NodeNet.Socket.prototype.connect = original;
  }
});
