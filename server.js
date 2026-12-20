import express from "express";
import { host, origin, server, networks } from "./config/server.js";
import { mcp } from "./mcp.js";
import { registerPairing } from "./server/pairing.js";
import { createPresence } from "./server/presence.js";
import { createViewer, requestError } from "./server/viewer.js";
import { registerProjects } from "./server/projects.js";

// Only the viewer routes are shared with an authenticated remote browser.
const local = express();
export const presence = createPresence();
const pairings = new Map();
const viewer = express.Router();
registerProjects(viewer);
viewer.use(createViewer(presence, pairings));
viewer.use(requestError);
local.use((req, res, next) => {
  if (
    req.headers.host !== host ||
    (req.headers.origin && req.headers.origin !== origin) ||
    req.headers["sec-fetch-site"] === "cross-site"
  )
    return res.sendStatus(403);
  next();
});
local.post("/mcp", express.json({ limit: server.jsonLimit }), (req, res) =>
  mcp(req, res, presence.notify),
);
local.all("/mcp", (_, res) => res.sendStatus(405));
registerPairing(local, viewer, networks, pairings, presence.notify);
local.use(viewer);
local.use(requestError);
export const listener = local.listen(server.port, server.loopback, () =>
  console.error(`InkSpace: ${origin}`),
);
