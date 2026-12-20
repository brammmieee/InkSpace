import express from "express";
import fs from "node:fs";
import path from "node:path";
import {
  projectEntry as project,
  projectRoot as root,
} from "./projectPaths.js";
import { origin, server } from "../config/server.js";
import { catalog, openStore } from "../store.js";
import { mcp } from "../mcp.js";
import { startSession } from "./build.js";
import { createPresence } from "./presence.js";
import { createViewer } from "./viewer.js";

// The pairing cookie grants access only to projects created by that pairing.
export function registerProjects(app) {
  const viewers = new Map();
  const authorized = ({ network, device }) =>
    !network || (device?.projects === true && device.expires > Date.now());
  app.use("/api/projects", (_, res, next) => {
    if (!authorized(res.locals))
      return res.status(403).json({
        error: "Enable Projects in Settings → Devices on the computer.",
      });
    next();
  });
  app.get("/api/projects", (_, res) => {
    const projects = [{ id: "", name: catalog().project }];
    const remote = res.locals.network;
    const ids = remote
      ? res.locals.device.owned?.keys() || []
      : fs.existsSync(root)
        ? fs.readdirSync(root)
        : [];
    for (const id of ids) {
      const entry = project(id);
      if (!entry) continue;
      try {
        const { project: name } = openStore(entry.data).catalog();
        projects.push({
          id,
          name,
          workspace: remote ? undefined : entry.workspace,
        });
      } catch {
        // An incomplete sync must not prevent opening other projects.
      }
    }
    res.json({ root: remote ? undefined : root, projects });
  });
  app.post(
    "/api/projects",
    express.json({ limit: "4kb" }),
    async (req, res) => {
      if (req.get("X-InkSpace-Build") !== "1") return res.sendStatus(403);
      const name =
        String(req.body?.name ?? "")
          .trim()
          .slice(0, 80) ||
        `Project ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
      const slug =
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "project";
      fs.mkdirSync(root, { recursive: true, mode: 0o700 });
      const folder = fs.mkdtempSync(path.join(root, slug + "-"));
      const workspace = path.join(folder, "workspace");
      fs.mkdirSync(workspace, { mode: 0o700 });
      const db = openStore(path.join(folder, "canvas"), name);
      const id = path.basename(folder);
      try {
        const session = await startSession(workspace, db);
        db.blank();
        if (res.locals.network) {
          if (!authorized(res.locals)) return res.sendStatus(403);
          const device = res.locals.device;
          device.owned ??= new Map();
          device.owned.set(id, session);
          device.notifyProjects = () => {
            for (const key of device.owned.keys()) viewers.get(key)?.notify();
          };
        }
      } catch (error) {
        // Remove only empty directories we just created.
        for (const dir of [db.dir, workspace, folder]) {
          if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
        }
        throw error;
      }
      res.json({ id });
    },
  );
  app.use("/p/:id", (req, res, next) => {
    const { id } = req.params;
    if (res.locals.network) {
      const device = res.locals.device;
      if (!authorized(res.locals) || !device.owned?.has(id))
        return res.status(403).json({
          error: "Project access unavailable. Return to the original project.",
        });
      // Never pass the original workspace's selected session to this viewer.
      res.locals.device = {
        id: device.id,
        expires: device.expires,
        projectSession: device.owned.get(id),
        get projects() {
          return device.projects;
        },
        get build() {
          return device.projects && device.build;
        },
        get chat() {
          return device.chat;
        },
      };
    }
    const entry = project(id);
    if (!entry) return res.sendStatus(404);
    if (!viewers.has(id)) {
      const db = openStore(entry.data);
      const presence = createPresence();
      const router = express.Router();
      router.post(
        "/mcp",
        (_, res, next) => (res.locals.network ? res.sendStatus(403) : next()),
        express.json({ limit: server.jsonLimit }),
        (req, res) => mcp(req, res, presence.notify, db, `${origin}/p/${id}`),
      );
      router.use(createViewer(presence, new Map(), db, entry.workspace));
      viewers.set(id, { router, notify: presence.notify });
    }
    viewers.get(id).router(req, res, next);
  });
}
