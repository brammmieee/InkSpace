import express from "express";
import { createServer } from "node:https";
import { randomBytes, randomUUID, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BlockList, createServer as createListener, isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import { once } from "node:events";
import QRCode from "qrcode";
import { sharing } from "../config/server.js";
import { pairingMinutes, pairingPath } from "../config/sharing.js";

const secret = () => randomBytes(sharing.secretBytes).toString("hex");

// Allow only configured on-link private addresses. Shared address space is
// also used by private overlays. Never admit a peer based on headers alone.
const privateIPs = new BlockList();
privateIPs.addSubnet("10.0.0.0", 8);
privateIPs.addSubnet("172.16.0.0", 12);
privateIPs.addSubnet("192.168.0.0", 16);
privateIPs.addSubnet("100.64.0.0", 10);

export function privatePeers(address, interfaces = networkInterfaces()) {
  if (!isIPv4(address) || !privateIPs.check(address)) return null;
  const nic = Object.values(interfaces)
    .flat()
    .find((item) => item.address === address && !item.internal && item.cidr);
  if (!nic) return null;
  const prefix = Number(nic.cidr.split("/")[1]);
  if (!Number.isInteger(prefix) || prefix < 16 || prefix > 32) return null;
  const peers = new BlockList();
  peers.addSubnet(address, prefix);
  return peers;
}

export function registerPairing(local, viewer, networks, sessions, notify) {
  const path = `/api/${pairingPath}`;
  const remote = express();
  let token, deadline, server, starting;
  const sockets = new Set();
  const routes = new Map();
  remote.use((req, res, next) => {
    const host = `${req.socket.localAddress}:${sharing.port}`;
    const origin = `https://${host}`;
    res.set("Cache-Control", "no-store");
    if (
      !routes
        .get(req.socket.localAddress)
        ?.peers.check(req.socket.remoteAddress) ||
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin) ||
      (req.method !== "GET" && req.headers.origin !== origin)
    )
      return res.sendStatus(403);
    next();
  });
  remote.get("/pair", (_, res) => {
    const nonce = secret();
    res.set(
      "Content-Security-Policy",
      `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'`,
    );
    res.send(`<meta name="viewport" content="width=device-width"><title>InkSpace</title><body>Pairing with InkSpace…
      <script nonce="${nonce}">
        const code = location.hash.slice(1);
        history.replaceState(null, "", "/pair");
        fetch("/pair", {method:"POST", headers:{"X-Markup-Code":code}})
          .then(r => {if(r.ok) location.replace("/"); else document.body.textContent="Scan a fresh pairing code from InkSpace."})
      </script>`);
  });
  remote.post("/pair", (req, res) => {
    if (!token || Date.now() >= deadline || req.get("X-Markup-Code") !== token)
      return res.sendStatus(403);
    token = null;
    const session = secret();
    const maxAge = sharing.sessionMs;
    sessions.set(session, {
      // A public identifier for workstation approval, never the session cookie.
      id: randomUUID(),
      platform:
        ["Android", "iPhone", "iPad", "Windows", "Macintosh", "Linux"].find(
          (os) => req.get("user-agent")?.includes(os),
        ) || "Device",
      build: false,
      address: req.socket.localAddress,
      expires: Date.now() + maxAge,
    });
    res.cookie("__Host-markup", session, {
      maxAge,
      secure: true,
      httpOnly: true,
      sameSite: "strict",
      path: "/",
    });
    res.sendStatus(204);
    notify();
  });
  remote.use((req, res, next) => {
    const session = req.headers.cookie
      ?.split(/;\s*/)
      .find((c) => c.startsWith("__Host-markup="))
      ?.split("=")[1];
    const grant = sessions.get(session);
    if (
      grant?.address !== req.socket.localAddress ||
      !(grant?.expires > Date.now())
    )
      return res
        .status(401)
        .send("Scan the QR code in InkSpace on your workstation.");
    res.locals.network = "private";
    res.locals.device = grant;
    next();
  });
  remote.use(viewer);

  function stop() {
    token = null;
    sessions.clear();
    routes.clear();
    server?.close();
    for (const socket of sockets) socket.destroy();
    server = null;
    notify();
  }
  async function listen() {
    for (const { address, directory } of networks) {
      const peers = privatePeers(address);
      if (!peers) continue;
      const cert = readFileSync(join(directory, "cert.pem"));
      const leaf = new X509Certificate(cert);
      if (!leaf.checkIP(address) || Date.parse(leaf.validTo) <= Date.now())
        throw Error(
          "Renew the pairing certificate for the configured address.",
        );
      const tls = createServer(
        { cert, key: readFileSync(join(directory, "key.pem")) },
        remote,
      );
      routes.set(address, { peers, tls });
    }
    if (!routes.size)
      throw Error("Connect to a configured private network first.");
    // IP-literal clients need not send SNI. Select TLS by destination before
    // the handshake, dropping unconfigured interfaces and off-subnet traffic.
    server = createListener((socket) => {
      const route = routes.get(socket.localAddress);
      if (!route?.peers.check(socket.remoteAddress)) return socket.destroy();
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
      route.tls.emit("connection", socket);
    });
    server.listen(sharing.port, "0.0.0.0");
    await once(server, "listening");
  }
  local.get(path, (_, res) =>
    res.json({ running: !!server?.listening, configured: !!networks.length }),
  );
  local.post(path, async (req, res) => {
    if (req.get("X-Markup-Pair") !== "1") return res.sendStatus(403);
    if (starting) return res.sendStatus(409);
    if (!server?.listening) {
      starting = true;
      try {
        await listen();
      } catch (error) {
        stop();
        throw error;
      } finally {
        starting = false;
      }
    }
    for (const [id, { expires }] of sessions)
      if (expires <= Date.now()) sessions.delete(id);
    const code = randomBytes(sharing.codeBytes).toString("hex");
    token = code;
    deadline = Date.now() + pairingMinutes * 60_000;
    const codes = await Promise.all(
      [...routes.keys()].map(async (address) => {
        const origin = `https://${address}:${sharing.port}`;
        return {
          origin,
          qr: await QRCode.toDataURL(`${origin}/pair#${code}`, sharing.qr),
        };
      }),
    );
    res.set("Cache-Control", "no-store").json({ codes });
  });
  local.delete(path, (req, res) => {
    if (req.get("X-Markup-Pair") !== "1") return res.sendStatus(403);
    if (starting) return res.sendStatus(409);
    stop();
    res.json({});
  });
}
