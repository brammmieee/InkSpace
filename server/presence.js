import { server } from "../config/server.js";

// Each open tab or installed window owns one EventSource connection.
export function createPresence() {
  const clients = new Map();
  function broadcast(message) {
    for (const response of clients.keys()) response.write(message);
  }
  function publishClients() {
    broadcast(
      `event: presence\ndata: ${JSON.stringify([...clients.values()])}\n\n`,
    );
  }
  setInterval(() => broadcast(": heartbeat\n\n"), server.heartbeatMs).unref();
  function subscribe(req, res) {
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
    });
    res.write("data: connected\n\n");
    const ua = req.get("user-agent") || "";
    const platform =
      ["Android", "iPhone", "iPad", "Windows", "Macintosh", "Linux"].find(
        (os) => ua.includes(os),
      ) || "Device";
    clients.set(res, {
      platform,
      network: res.locals.network || "local",
      pwa: req.query.mode === "standalone",
      id: String(req.query.id || "").slice(0, server.clientIdLength),
    });
    publishClients();
    res.on("close", () => {
      clients.delete(res);
      publishClients();
    });
  }
  return { subscribe, notify: () => broadcast("data: update\n\n") };
}
