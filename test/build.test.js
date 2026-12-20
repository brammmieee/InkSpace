import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import express from "express";
import { once } from "node:events";
import { chatMessages } from "../server/opencode.js";

test("chat returns chronological conversation text only", () => {
  const rows = [
    {
      id: "b",
      type: "assistant",
      content: [
        { type: "reasoning", text: "private" },
        { type: "tool", text: "output" },
        { type: "text", text: "Reply", native: { extra: 1 } },
      ],
    },
    { id: "hidden", type: "synthetic", text: "internal" },
    { id: "a", type: "user", text: "Hello", files: ["attachment"] },
  ];
  assert.deepEqual(chatMessages(rows), [
    { id: "a", role: "user", text: "Hello" },
    { id: "b", role: "assistant", text: "Reply" },
  ]);
});

test("builds pin a saved sketch and session; only explicit acceptance activates the model", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ink-test-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  process.env.HOME = process.env.MARKUP_DIR = tmp;
  delete process.env.INKSPACE_ADAPTER;
  const db = await import("../store.js");
  const { registerBuild } = await import("../server/build.js");
  const { requestError } = await import("../server/viewer.js");
  const app = express();
  const pairings = new Map(
    ["phone", "other"].map((key) => [
      key,
      {
        id: crypto.randomUUID(),
        platform: "Android",
        build: false,
        expires: Date.now() + 60000,
      },
    ]),
  );
  app.use(express.json(), (req, res, next) => {
    res.locals.network = req.get("remote");
    res.locals.device = pairings.get(res.locals.network);
    next();
  });
  const source = db.blank();
  const mark = {
    id: crypto.randomUUID(),
    mode: "surface",
    color: "#70f4ce",
    width: 4,
    view: {
      eye: [0, 0, 1],
      target: [0, 0, 0],
      ortho: false,
      zoom: 1,
      aspect: 1,
      hidden: [],
    },
    points: [[0, 0, 0]],
    parts: ["panel"],
    breaks: [],
  };
  const version = db.save(source, {
    version: 0,
    strokes: [mark, { ...mark, id: crypto.randomUUID() }],
    imageId: mark.id,
    image: "data:image/jpeg;base64,YQ==",
    detailImage: "data:image/jpeg;base64,Yg==",
  });
  let task;
  const prompts = [];
  registerBuild(
    app,
    () => {},
    {
      name: "Fixture",
      messages: async (id) => [{ id: "msg", role: "assistant", text: id }],
      prompt: async (...args) => prompts.push(args),
      list: async () => [{ id: "other", title: "Second", privateData: true }],
      connect: async (id) => ({ id, title: "Test" }),
      build: async (id, request) => {
        assert.equal(id, task ? "chosen" : "other");
        if (!task) assert.match(request.text, /with SolidCraft/);
        const snapshot = JSON.parse(
          fs.readFileSync(path.join(request.folder, "sketch.json")),
        );
        assert.equal(snapshot.id, source);
        const [current, legacy] = snapshot.strokes;
        assert.equal(fs.readFileSync(current.image, "utf8"), "a");
        assert.equal(fs.readFileSync(current.detailImage, "utf8"), "b");
        assert.equal(legacy.detailImage, undefined);
        task = { ...Promise.withResolvers(), ...request };
        return { done: task.promise, stop: () => task.resolve() };
      },
    },
    pairings,
  );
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
    version,
    sketch: source,
    instruction: "Model",
    engine: "Sculta",
  };
  assert.equal((await post("link", data, "wifi")).status, 403);
  assert.equal((await post("link", data)).status, 200);
  assert.equal((await post("start", data, "wifi")).status, 403);
  const status = async (remote) =>
    (await fetch(url, { headers: { remote } })).json();
  const phone = await status("phone");
  assert.equal(phone.link, null);
  assert.equal(phone.devices, undefined);
  const grant = { id: phone.device, session: data.id, enabled: true };
  assert.equal((await post("device", grant, "phone")).status, 403);
  assert.equal(
    (await post("device", { ...grant, session: "stale" })).status,
    400,
  );
  assert.equal((await post("device", grant)).status, 200);
  assert.equal((await status("phone")).canProjects, false);
  assert.equal(
    (await post("device", { ...grant, projects: true })).status,
    200,
  );
  assert.equal((await status("phone")).canProjects, true);
  assert.equal((await status("other")).canProjects, false);
  assert.equal((await status("phone")).link.id, data.id);
  assert.equal((await status("")).devices.filter((d) => d.build).length, 1);
  assert.equal((await post("device", grant, "phone")).status, 403);
  assert.equal((await post("link", data, "phone")).status, 403);
  assert.equal((await post("start", data, "other")).status, 403);
  const chat = (remote) =>
    fetch(url + "/chat?id=chosen", { headers: { remote } });
  const prompt = { id: "chosen", text: " follow up ", delivery: "steer" };
  assert.equal((await chat("phone")).status, 403);
  assert.equal((await post("chat", prompt, "phone")).status, 403);
  assert.equal((await post("device", { ...grant, chat: true })).status, 200);
  assert.equal((await chat("phone")).status, 200);
  assert.equal((await chat("other")).status, 403);
  assert.equal(
    (await post("chat", { ...prompt, id: "other" }, "phone")).status,
    400,
  );
  assert.equal((await post("chat", prompt, "phone")).status, 200);
  assert.equal(
    (await post("chat", { ...prompt, delivery: "queue" })).status,
    200,
  );
  assert.deepEqual(prompts, [
    ["chosen", "follow up", "steer"],
    ["chosen", "follow up", "queue"],
  ]);
  assert.equal(
    (await post("device", { ...grant, enabled: false })).status,
    200,
  );
  assert.equal((await post("start", data, "phone")).status, 403);
  assert.equal((await chat("phone")).status, 403);
  const list = () => fetch(url + "/sessions", { headers: { remote: "phone" } });
  assert.equal((await list()).status, 403);
  assert.equal(
    (await post("device", { ...grant, sessions: true })).status,
    200,
  );
  assert.deepEqual(await (await list()).json(), {
    sessions: [{ id: "other", title: "Second" }],
  });
  assert.equal((await post("choose", { id: "new" }, "phone")).status, 400);
  assert.equal((await post("choose", { id: "other" }, "phone")).status, 200);
  assert.equal((await status("phone")).link.id, "other");
  assert.equal((await status("")).link.id, "chosen");
  assert.equal((await post("start", data, "phone")).status, 400);
  assert.equal((await post("start", { ...data, id: "other" })).status, 400);
  assert.equal((await post("start", { ...data, version: 0 })).status, 400);
  for (const action of ["reject", "accept"]) {
    assert.equal(
      (action === "reject"
        ? await post(
            "start",
            { ...data, id: "other", engine: "SolidCraft" },
            "phone",
          )
        : await post("start", data)
      ).status,
      200,
    );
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
    assert.equal((await status("other")).job, null);
    assert.equal(
      (await post("decision", { id: job.id, action }, "other")).status,
      403,
    );
    assert.equal(db.catalog().active, source);
    assert.equal((await post("decision", { id: job.id, action })).status, 200);
    assert.equal(
      db.catalog().active,
      action === "accept" ? job.result : source,
    );
  }
  assert.equal((await post("link", { id: "different" })).status, 200);
  assert.equal((await status("phone")).remote, false);
  pairings.get("phone").expires = 0;
  assert.equal(
    (await post("device", { ...grant, session: "different" })).status,
    400,
  );
});
