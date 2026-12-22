import * as NodeNet from "node:net";

const isLoopback = (host: unknown) =>
  host === "127.0.0.1" || host === "::1" || host === "localhost";

export function allowPortableRequest(raw: string, resourceType: string, preview = false): boolean {
  const url = URL.parse(raw);
  if (!url) return false;
  const frame = resourceType === "mainFrame" || resourceType === "subFrame";
  if (url.protocol === "t3code:")
    return !preview && resourceType !== "subFrame" && url.host === "app";
  if (raw === "about:blank") return true;
  if (frame && (!preview || (url.protocol !== "http:" && url.protocol !== "https:"))) return false;
  switch (url.protocol) {
    case "http:":
    case "https:":
    case "ws:":
    case "wss:":
      return preview || isLoopback(url.hostname) || url.hostname === "[::1]";
    case "blob:":
    case "data:":
      return true;
    default:
      return false;
  }
}

const localPipe = (path: unknown) =>
  typeof path === "string" &&
  (path.startsWith("\\\\.\\pipe\\") || path.startsWith("\\\\?\\pipe\\"));

// net.connect and TLS also pass a normalized [options, callback] tuple to Socket.connect.
// Pin localhost to a literal so neither the resolver nor a custom lookup can redirect it.
function localArguments(args: unknown[]): unknown[] | undefined {
  const [first, second, callback] = args;
  if (Array.isArray(first)) return localArguments(first);
  if (typeof first === "object" && first !== null) {
    if ("path" in first && first.path) return localPipe(first.path) ? args : undefined;
    const host = "host" in first ? first.host : undefined;
    if (host !== undefined && !isLoopback(host)) return undefined;
    return [{ ...first, host: host === "::1" ? "::1" : "127.0.0.1" }, second];
  }
  if (typeof first === "string" && !/^\d+$/.test(first)) return localPipe(first) ? args : undefined;
  if (typeof second === "function") return [first, "127.0.0.1", second];
  if (second !== undefined && !isLoopback(second)) return undefined;
  return [first, second === "::1" ? "::1" : "127.0.0.1", callback];
}

/** Applies only to m4code's Node processes. OpenCode connects to its provider in a separate process. */
export function restrictPortableSockets(): void {
  NodeNet.Socket.prototype.connect = new Proxy(NodeNet.Socket.prototype.connect, {
    apply(connect, socket: NodeNet.Socket, args: unknown[]) {
      const local = localArguments(args);
      if (local) return Reflect.apply(connect, socket, local);
      // Callers attach error handlers after connect returns.
      queueMicrotask(() =>
        socket.destroy(new Error("Portable mode only allows local connections.")),
      );
      return socket;
    },
  });
}
