import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import express from "express";

test("a fresh project keeps its empty workspace, canvas and session separate", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ink-projects-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  process.env.HOME = tmp;
  process.env.MARKUP_DIR = path.join(tmp, "primary");
  process.env.INKSPACE_PROJECTS = path.join(tmp, "projects");
  process.env.INKSPACE_ADAPTER = path.join(tmp, "fixture.mjs");
  fs.writeFileSync(
    process.env.INKSPACE_ADAPTER,
    `export function createAdapter(workspace) {
    return { name:"Fixture",connect:async(id,title)=>({id:workspace,title}) };
  }`,
  );
  const { registerProjects } = await import("../server/projects.js");
  const { requestError } = await import("../server/viewer.js");
  const primary = await import("../store.js");
  const original = primary.blank();
  const phone = {
    id: "phone",
    expires: Date.now() + 60000,
    choice: { id: "unrelated" },
  };
  const other = { id: "other", expires: phone.expires, projects: true };
  function start() {
    const app = express();
    app.use((req, res, next) => {
      if (req.get("remote")) {
        res.locals.network = "private";
        res.locals.device = req.get("remote") === "phone" ? phone : other;
      }
      next();
    });
    registerProjects(app);
    app.use(requestError);
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    return once(server, "listening").then(
      () => `http://127.0.0.1:${server.address().port}`,
    );
  }
  const url = await start();
  const endpoint = url + "/api/projects";
  assert.equal((await fetch(endpoint, { method: "POST" })).status, 403);
  const create = async () =>
    (
      await (
        await fetch(endpoint, {
          method: "POST",
          headers: {
            "X-InkSpace-Build": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name: "../My design" }),
        })
      ).json()
    ).id;
  const a = await create(),
    b = await create();
  assert.notEqual(a, b);
  assert.match(a, /^my-design-/);
  const get = async (base, id, route) =>
    (await fetch(`${base}/p/${id}/api/${route}`)).json();
  const workspace = path.join(process.env.INKSPACE_PROJECTS, a, "workspace");
  assert.deepEqual(fs.readdirSync(workspace), []);
  const project = await get(url, a, "project");
  assert.equal(project.revisions.length, 1);
  assert.equal(project.revisions[0].blank, true);
  assert.deepEqual((await get(url, a, "sketch/" + project.active)).strokes, []);
  assert.notEqual(project.active, (await get(url, b, "project")).active);
  assert.equal(primary.catalog().active, original);
  assert.equal(
    (await get(url, b, "sketch/" + project.active)).error,
    "Unknown sketch",
  );
  assert.equal((await get(url, a, "build")).link.id, workspace);
  const restarted = await start();
  assert.equal((await get(restarted, a, "build")).link.id, workspace);
  assert.equal(
    (await (await fetch(restarted + "/api/projects")).json()).projects.length,
    3,
  );
  const mobile = (route, method = "GET", remote = "phone") =>
    fetch(url + route, {
      method,
      headers: {
        remote,
        "X-InkSpace-Build": "1",
        "Content-Type": "application/json",
      },
      body: method === "POST" ? "{}" : undefined,
    });
  assert.equal((await mobile("/api/projects", "POST")).status, 403);
  phone.projects = true;
  const { id } = await (await mobile("/api/projects", "POST")).json();
  assert.ok(id);
  const list = await (await mobile("/api/projects")).json();
  assert.deepEqual(
    list.projects.map((p) => p.id),
    ["", id],
  );
  assert.equal(list.root, undefined);
  assert.equal(list.projects[1].workspace, undefined);
  const route = `/p/${id}`;
  assert.equal((await mobile(`/p/${a}/api/project`)).status, 403);
  assert.equal(
    (await mobile(route + "/api/project", "GET", "other")).status,
    403,
  );
  assert.equal((await mobile(route + "/mcp", "POST")).status, 403);
  const status = async () => (await mobile(route + "/api/build")).json();
  assert.equal((await status()).link, null);
  phone.build = true;
  assert.equal((await status()).link.id, phone.owned.get(id));
  assert.equal((await status()).canSwitch, false);
  phone.projects = false;
  assert.equal((await mobile(route + "/api/project")).status, 403);
});
