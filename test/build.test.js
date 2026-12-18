import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import express from "express";
import { once } from "node:events";

test("builds pin a saved sketch and session; only explicit acceptance activates the model", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ink-test-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  process.env.HOME = process.env.MARKUP_DIR = tmp;
  delete process.env.INKSPACE_ADAPTER;
  const db = await import("../store.js");
  const { registerBuild } = await import("../server/build.js");
  const { requestError } = await import("../server/viewer.js");
  const app = express();
  app.use(express.json(), (req, res, next) => {
    res.locals.network = req.get("remote");
    next();
  });
  const source = db.blank();
  let task;
  registerBuild(app, () => {}, {
    name: "Fixture",
    connect: async (id) => ({ id, title: "Test" }),
    build: async (id, request) => {
      assert.equal(id, "chosen");
      assert.equal(
        JSON.parse(fs.readFileSync(path.join(request.folder, "sketch.json")))
          .id,
        source,
      );
      task = { ...Promise.withResolvers(), ...request };
      return { done: task.promise, stop: () => task.resolve() };
    },
  });
  app.use(requestError);
  const listener = app.listen(0, "127.0.0.1");
  await once(listener, "listening");
  t.after(() => listener.close());
  const url = `http://127.0.0.1:${listener.address().port}/api/build`;
  const post = async (route, body, remote = "") =>
    fetch(url + "/" + route, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-InkSpace-Build": "1",
        remote,
      },
      body: JSON.stringify(body),
    });
  const get = async () => (await (await fetch(url)).json()).job;
  const data = {
    id: "chosen",
    version: 0,
    sketch: source,
    instruction: "Model",
    engine: "Sculta",
  };
  assert.equal((await post("link", data, "wifi")).status, 403);
  assert.equal((await post("link", data)).status, 200);
  assert.equal((await post("start", data, "wifi")).status, 403);
  assert.equal((await post("start", { ...data, id: "other" })).status, 400);
  assert.equal((await post("start", { ...data, version: 1 })).status, 400);
  for (const action of ["reject", "accept"]) {
    assert.equal((await post("start", data)).status, 200);
    assert.equal((await post("start", data)).status, 400);
    const json = Buffer.from('{"meshes":[{}]}');
    const glb = Buffer.alloc(20 + json.length);
    glb.write("glTF");
    glb.writeUInt32LE(2, 4);
    glb.writeUInt32LE(glb.length, 8);
    glb.writeUInt32LE(json.length, 12);
    glb.write("JSON", 16);
    json.copy(glb, 20);
    fs.writeFileSync(task.output, glb);
    task.resolve();
    const job = await get();
    assert.equal(job.state, "ready");
    assert.equal(db.catalog().active, source);
    assert.equal((await post("decision", { id: job.id, action })).status, 200);
    assert.equal(
      db.catalog().active,
      action === "accept" ? job.result : source,
    );
  }
});
