import express from "express";
import { createServer } from "node:https";
import { randomBytes, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BlockList } from "node:net";
import QRCode from "qrcode";
import { sharing } from "../config/server.js";
import { pairingMinutes } from "../config/sharing.js";

const secret = () => randomBytes(sharing.secretBytes).toString("hex");

// Only the loopback app mounts these controls. The TLS listener shares the
// viewer routes, never the MCP or pairing management endpoints.
export function registerPairing(
  local,
  viewer,
  { address, directory, name: network, prefix },
) {
  const path = `/api/${network}`;
  if (!address || !directory) {
    local.get(path, (_, res) => res.json({ running: null }));
    return;
  }
  const host = `${address}:${sharing.port}`;
  const origin = `https://${host}`;
  const subnet = new BlockList();
  subnet.addSubnet(address, prefix);
  const remote = express();
  let token, deadline, server;
  const sessions = new Map();
  remote.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !subnet.check(req.socket.remoteAddress) ||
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
    sessions.set(session, Date.now() + maxAge);
    res.cookie("__Host-markup", session, {
      maxAge,
      secure: true,
      httpOnly: true,
      sameSite: "strict",
      path: "/",
    });
    res.sendStatus(204);
  });
  remote.use((req, res, next) => {
    const session = req.headers.cookie
      ?.split(/;\s*/)
      .find((c) => c.startsWith("__Host-markup="))
      ?.split("=")[1];
    if (!(sessions.get(session) > Date.now()))
      return res
        .status(401)
        .send("Scan the QR code in InkSpace on your workstation.");
    res.locals.network = network;
    next();
  });
  remote.use(viewer);

  local.get(path, (_, res) => res.json({ running: !!server?.listening }));
  local.post(path, async (req, res) => {
    if (req.get("X-Markup-Pair") !== "1") return res.sendStatus(403);
    if (!server?.listening) {
      const cert = readFileSync(join(directory, "cert.pem"));
      if (!new X509Certificate(cert).checkIP(address))
        throw Error(`Certificate does not match the ${network} address.`);
      server = createServer(
        { cert, key: readFileSync(join(directory, "key.pem")) },
        remote,
      );
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(sharing.port, address, resolve);
      });
    }
    for (const [id, expires] of sessions)
      if (expires <= Date.now()) sessions.delete(id);
    token = randomBytes(sharing.codeBytes).toString("hex");
    deadline = Date.now() + pairingMinutes * 60_000;
    res.set("Cache-Control", "no-store").json({
      origin,
      qr: await QRCode.toDataURL(`${origin}/pair#${token}`, sharing.qr),
    });
  });
  local.delete(path, (_, res) => {
    token = null;
    sessions.clear();
    server?.close();
    server?.closeAllConnections();
    server = null;
    res.json({});
  });
}
