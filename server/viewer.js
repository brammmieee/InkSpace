import express from "express";
import { fileURLToPath } from "node:url";
import { server } from "../config/server.js";
import { limits } from "../config/drawing.js";
import * as primary from "../store.js";
import { registerBuild } from "./build.js";

export function requestError(err, req, res, next) {
  if (res.headersSent) return next(err);
  res.status(400).json({ error: err.message.slice(0, server.errorLength) });
}

export function createViewer(
  { subscribe, notify },
  pairings,
  db = primary,
  workspace,
) {
  const app = express();
  app.use((req, res, next) => {
    res.set("Cross-Origin-Resource-Policy", "same-origin");
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' data: blob:; frame-ancestors 'none'",
    );
    next();
  });
  app.use(express.json({ limit: server.jsonLimit }));
  registerBuild(app, notify, undefined, pairings, db, workspace);
  app.get("/events", subscribe);
  app.get("/api/project", (_, res) => res.json(db.catalog()));
  app.get("/api/model/:id", (req, res) => res.sendFile(db.glb(req.params.id)));
  app.get("/api/parts/:id", (req, res) => res.json(db.parts(req.params.id)));
  app.get("/api/sketch/:id", (req, res) => res.json(db.get(req.params.id)));
  app.get("/api/updates/:id", (req, res) => {
    const { proposals, version } = db.get(req.params.id);
    res.json({ proposals, version });
  });

  // Database operations are synchronous. Notify other windows only on success.
  const mutate = (run) => (req, res) => {
    res.json(run(req) ?? {});
    notify();
  };
  app.post(
    "/api/blank",
    mutate(() => ({ id: db.blank() })),
  );
  app.post(
    "/api/revision",
    express.raw({ type: "model/gltf-binary", limit: server.modelLimit }),
    mutate(({ query, body }) => ({
      id: db.addRevision(
        String(query.name || "Revision").slice(0, limits.revisionNameLength),
        body,
      ),
    })),
  );
  app.post(
    "/api/new",
    mutate(({ body }) => ({
      id: db.create(
        body.revision,
        String(body.name || "").slice(0, limits.nameLength),
      ),
    })),
  );
  app.post(
    "/api/active/:id",
    mutate(({ params }) => db.activate(params.id)),
  );
  app.put(
    "/api/sketch/:id",
    mutate(({ params, body }) => ({ version: db.save(params.id, body) })),
  );
  app.delete(
    "/api/proposal/:id/:proposal",
    mutate(({ params }) =>
      db.proposals(params.id, (items) =>
        items.filter((p) => p.id !== params.proposal),
      ),
    ),
  );
  app.use(express.static(fileURLToPath(new URL("../dist", import.meta.url))));
  app.use(requestError);
  return app;
}
