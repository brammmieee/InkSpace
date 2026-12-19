// Isolated integration test; pass a GLB with a part near the viewport centre.
import { chromium } from "playwright-core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
process.env.MARKUP_DIR = mkdtempSync(join(tmpdir(), "review-"));
process.env.PORT = process.env.SMOKE_PORT || "14317";
const db = await import("./store.js");
const file = readFileSync(process.argv[2]);
const id = db.addRevision(
  "Test",
  file,
  process.argv[3] ? JSON.parse(readFileSync(process.argv[3])) : {},
);
const server = spawn(process.execPath, ["server.js"], {
  stdio: ["ignore", "inherit", "pipe"],
});
let b;
const url = `http://127.0.0.1:${process.env.PORT}`;
const client = new Client({ name: "test", version: "1" });
try {
  await Promise.race([
    once(server.stderr, "data"),
    once(server, "exit").then(() => {
      throw Error("server failed");
    }),
  ]);
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url + "/mcp")),
  );
  const call = async (name, args = {}) => {
    const response = await client.callTool({ name, arguments: args });
    assert(!response.isError, response.content[0].text);
    return response.content;
  };
  const read = async () => JSON.parse((await call("read_sketch"))[0].text);
  assert.equal((await read()).sketch, id);
  assert.equal(
    (
      await fetch(url + "/api/project", {
        headers: { Origin: "https://example.com" },
      })
    ).status,
    403,
  );
  b = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await b.newPage({ viewport: { width: 960, height: 672 } });
  // Software rendering of large assemblies can delay input and layout.
  const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS || 45000);
  page.setDefaultTimeout(timeoutMs);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 160));
  });
  const linked = {
    local: true,
    agent: "OpenCode",
    link: { id: "fixture", title: "Test" },
  };
  const builds = [];
  await page.route("**/api/build", (route) => route.fulfill({ json: linked }));
  await page.route("**/api/build/start", (route) => {
    builds.push(route.request().postDataJSON());
    return route.fulfill({ json: linked });
  });
  await page.goto(url);
  const button = (title) => page.locator(`button[title="${title}"]`);
  const ready = 'button[title="Drawing palette"]:enabled';
  await page.waitForSelector(ready);
  await page.mouse.click(10, 10, { button: "right" });
  await button("Mint").click();
  await button("8 px").click();
  await button("Surface").click();
  assert.equal(await page.locator(".palette").count(), 0);
  await page.keyboard.press("n");
  await page.waitForSelector("aside");
  const checkBuild = async (browserPage) => {
    const row = browserPage.locator("aside .build");
    await row.waitFor();
    assert(await row.evaluate((el) => el.scrollWidth <= el.clientWidth));
  };
  await checkBuild(page);
  const send = async (action) => {
    await Promise.all([page.waitForResponse("**/api/build/start"), action()]);
  };
  await send(() => page.keyboard.press("Control+Enter"));
  await page.getByLabel("Build instructions").fill("sidebar test");
  await checkBuild(page);
  await button("Close drawer").click();
  assert.equal(await page.locator(".build").count(), 0);
  await send(() => page.keyboard.press("Control+Enter"));
  await button("Toggle sidebar").click();
  assert.equal(
    await page.getByLabel("Build instructions").inputValue(),
    "sidebar test",
  );
  await send(() =>
    page.getByRole("button", { name: "Build", exact: true }).click(),
  );
  assert.deepEqual(
    builds.map((b) => b.instruction),
    ["", "sidebar test", "sidebar test"],
  );
  for (const name of ["Drawing", "Camera", "Outliner", "Review"]) {
    const section = page.getByRole("button", {
      name: "Toggle " + name,
      exact: true,
    });
    await section.click();
    assert.equal(await section.getAttribute("aria-expanded"), "false");
    await section.click();
    assert.equal(await section.getAttribute("aria-expanded"), "true");
  }
  assert.equal(
    await page.evaluate(async () => !!(await navigator.serviceWorker.ready)),
    true,
  );
  assert.equal((await page.locator("canvas").first().boundingBox()).width, 960);
  const draw = async (x, y, endX, endY) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(endX, endY, { steps: 5 });
    await page.mouse.up();
  };
  const saved = async (fn) => {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "PUT"),
      fn(),
    ]);
    assert.equal(response.status(), 200);
    console.log("Saved", db.get(id).strokes.at(-1)?.mode);
  };
  for (const [key, label] of Object.entries({
    q: "Select",
    w: "Surface",
    e: "Eraser",
    a: "3D plane",
    s: "View",
    t: "Measure",
    Tab: "Edit",
  })) {
    await page.keyboard.press(key);
    assert.equal(
      await page.locator(".drawer-tools .active").getAttribute("title"),
      `Use ${label}`,
    );
    await page.keyboard.press("y");
    await page.waitForSelector(`button[title="${label}"].active`);
    assert.equal(
      await button(label).locator("kbd").textContent(),
      key.toUpperCase() === "TAB" ? "Tab" : key.toUpperCase(),
    );
    await page.keyboard.press("Escape");
  }
  await page.keyboard.press("w");
  const cdp = await page.context().newCDPSession(page);
  const pen = async (type, x, y, modifiers = 0) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      pointerType: "pen",
      x,
      y,
      modifiers,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      force: 0.6,
    });
  const canvas = page.locator("canvas").first();
  for (const [mod, flags] of [
    ["", 0],
    ["Shift", 8],
    ["Control", 2],
  ]) {
    const before = await canvas.screenshot();
    if (mod) await page.keyboard.down(mod);
    await page.keyboard.down("Space");
    await pen("mousePressed", 530, 400, flags);
    await pen("mouseMoved", 590, 460, flags);
    await pen("mouseReleased", 590, 460, flags);
    await page.keyboard.up("Space");
    if (mod) await page.keyboard.up(mod);
    assert(
      !before.equals(await canvas.screenshot()),
      `No navigation with ${mod} Space`,
    );
    assert.equal(db.get(id).strokes.length, 0);
    await page.keyboard.press("b");
  }
  await saved(() => draw(555, 438, 595, 472));
  assert.equal(db.get(id).strokes[0].color, "#70f4ce");
  assert.equal(db.get(id).strokes[0].width, 8);
  await saved(() => page.keyboard.press("Control+z"));
  assert.equal(
    db.get(id).strokes.length,
    0,
    "Undo removes the stroke just drawn",
  );
  await saved(() => page.keyboard.press("Control+Shift+z"));
  assert.equal(db.get(id).strokes.length, 1);
  const first = (await read()).strokes[0];
  assert(first.parts.length > 0);
  const result = await call("view_stroke", { geometry: true });
  assert(JSON.parse(result[0].text).points.length > 2);
  assert.equal(result[1].type, "image");
  assert.equal(result[2].mimeType, "image/jpeg");
  assert.notEqual(result[1].data, result[2].data);
  const visible = async () =>
    parseInt(await page.locator("footer").innerText());
  const total = await visible();
  await page.keyboard.press("q");
  await page.mouse.click(565, 447);
  await page.keyboard.press("h");
  assert.equal(await visible(), total - 1);
  await page.keyboard.press("Control+z");
  assert.equal(await visible(), total, "Undo should reveal the hidden part");
  assert(await button("Hide selected").isEnabled());
  await page.keyboard.press("Control+Shift+z");
  assert.equal(await visible(), total - 1);
  await button("Undo (Ctrl Z)").click();
  assert.equal(await visible(), total);
  assert.equal((await read()).strokes.length, 1);
  await page.keyboard.press("w");
  await page.keyboard.press("e");
  await saved(() => page.mouse.click(565, 447));
  assert.equal((await read()).strokes.length, 0);
  await saved(() => page.keyboard.press("z"));
  await saved(() => page.keyboard.press("x"));
  assert.equal((await read()).strokes.length, 0);
  await saved(() => page.keyboard.press("Control+z"));
  await page.keyboard.press("e");
  await call("propose", {
    sketch: id,
    label: "Test highlight",
    parts: first.parts,
    points: [first.start, first.end],
  });
  await button("Agent").click();
  await page.getByText("Test highlight").waitFor();
  await button("Toggle proposals").click();
  await button("Dismiss proposal").click();
  await button("Sketch").click();
  await page.keyboard.press("a");
  await page.keyboard.down("Control");
  await saved(() => draw(565, 442, 405, 427));
  await page.keyboard.up("Control");
  const plane = db.get(id).strokes[1];
  assert.equal(plane.mode, "plane");
  assert.equal(plane.anchored.length, 2);
  const planeView = await call("view_stroke", { stroke: plane.id });
  assert.equal(planeView[1].mimeType, "image/jpeg");
  assert.equal(planeView.length, 2);
  await page.keyboard.press("Tab");
  await saved(() => draw(485, 434, 480, 402));
  assert.notDeepEqual(db.get(id).strokes[1].points, plane.points);
  await page.keyboard.press("s");
  await saved(() => draw(240, 190, 490, 320));
  await saved(() => draw(240, 220, 490, 350));
  await page.keyboard.press("e");
  await saved(() => draw(300, 190, 300, 280));
  assert.equal((await read()).strokes.length, 2);
  await saved(() => page.keyboard.press("Control+z"));
  assert.equal((await read()).strokes.length, 4);
  await saved(() => button("Delete stroke").last().click());
  await page.keyboard.press("t");
  await page.mouse.click(565, 442);
  await saved(() => page.mouse.click(405, 427));
  assert.match((await read()).strokes[3].label, /mm$/);
  await saved(() => page.keyboard.press("Control+z"));
  await saved(() => button("Redo").click());
  await page.keyboard.press("Numpad1");
  await page.keyboard.press("Numpad5");
  await page.mouse.move(400, 300);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(450, 320);
  await page.mouse.up({ button: "middle" });
  await button("Reset view").click();
  if (process.env.SCREENSHOT)
    await page.screenshot({ path: process.env.SCREENSHOT });
  await page.reload();
  await page.waitForSelector(ready);
  await page.keyboard.press("n");
  await page.waitForSelector("aside");
  assert.equal(await button("Recall drawing view").count(), 4);
  assert.equal((await read()).strokes.length, 4);
  const second = await b.newPage();
  await second.goto(url);
  assert.equal(await button("Devices").isVisible(), false);
  await button("Settings").click();
  await page.getByLabel("Theme", { exact: true }).waitFor();
  await button("Keyboard shortcuts").waitFor();
  await button("Devices").click();
  await page.waitForFunction(
    () => document.querySelectorAll(".device").length === 2,
  );
  await button("Close devices").click();
  await button("Settings").click();
  await second.waitForSelector(ready);
  await second.keyboard.press("n");
  await saved(() => button("Delete stroke").last().click());
  await second.waitForFunction(
    () =>
      document.querySelectorAll('button[title="Recall drawing view"]')
        .length === 3,
  );
  await second.close();
  await page.locator("input[type=file]").setInputFiles(process.argv[2]);
  // The old canvas stays ready while the next sketch is being fetched.
  await page.waitForFunction(
    (id) => location.hash.slice(1) !== id && !!location.hash,
    id,
  );
  await button("Switch revision with same camera").waitFor();
  await page.waitForSelector(ready);
  assert.equal((await read()).sketch, id);
  await button("Switch revision with same camera").click();
  await page.waitForFunction((id) => location.hash.slice(1) === id, id);
  await page.waitForSelector(ready);
  await button("Recall drawing view").first().waitFor();
  assert.equal(await button("Recall drawing view").count(), 3);
  await page.keyboard.press("p");
  await page.waitForSelector(".stage.plane");
  assert.equal(
    await page.evaluate(() => document.elementFromPoint(90, 190).tagName),
    "CANVAS",
  );
  await saved(() => draw(90, 190, 170, 290));
  assert(
    db
      .get(id)
      .strokes.at(-1)
      .parts.every((x) => x === null),
  );
  const planes = page.getByLabel("Drawing plane");
  await page.keyboard.down("a");
  await planes.waitFor();
  await page.keyboard.up("a");
  await button("Plane: XY").click();
  await page.getByLabel("Plane offset in mm").fill("40");
  await button("Look at plane").click();
  await saved(() => draw(120, 250, 220, 340));
  const a = db.get(id).strokes.at(-1);
  assert.equal(a.plane.offsetMm, 40);
  await page.keyboard.press("f");
  await page.keyboard.press("w");
  await page.keyboard.press("f");
  await page.getByText("Pick a face", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByText("Pick a face", { exact: true })
    .waitFor({ state: "hidden" });
  await page.keyboard.press("q");
  await button("Recall drawing view").last().click();
  await page.locator(".stage.plane").waitFor();
  await button("Plane settings").click();
  assert.equal(await button("Plane: XY").getAttribute("aria-pressed"), "true");
  assert.equal(await page.getByLabel("Plane offset in mm").inputValue(), "40");
  await page.keyboard.press("Escape");
  assert(a.points.every((p) => Math.abs(p[1] - a.view.target[1]) < 1e-6));
  await button("Reset view").click();
  const beforeDepth = db.get(id).version;
  await page.keyboard.press("f");
  await page.keyboard.press("f");
  await page.mouse.click(565, 442);
  await button("Plane settings").click();
  assert.equal(
    await button("Plane: Face").getAttribute("aria-pressed"),
    "true",
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("a");
  await page.mouse.click(565, 442);
  await page.keyboard.down("f");
  await pen("mousePressed", 300, 300);
  await pen("mouseMoved", 300, 260);
  await pen("mouseReleased", 300, 260);
  await page.keyboard.up("f");
  await page.mouse.click(300, 300, { button: "right" });
  await planes.waitFor();
  assert.equal(
    await button("Plane: View").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.getByLabel("Plane offset in mm").inputValue(), "20");
  assert.equal(
    db.get(id).version,
    beforeDepth,
    "Depth and offset do not draw strokes",
  );
  const toolBounds = await page.locator(".palette").boundingBox();
  const planeBounds = await planes.boundingBox();
  assert(planeBounds.x >= toolBounds.x + toolBounds.width);
  await button("Plane: XZ").click();
  assert.equal(await button("Plane: XZ").getAttribute("aria-pressed"), "true");
  await button("3D plane").hover();
  await page.mouse.down();
  await page.locator(".palette").waitFor({ state: "hidden" });
  await planes.waitFor();
  await page.mouse.up();
  await button("Plane: Face").click();
  await page.mouse.click(565, 442);
  await button("Plane settings").click();
  await button("Look at plane").waitFor();
  await button("Plane: 3 points").click();
  for (const [x, y] of [
    [565, 442],
    [405, 427],
    [480, 261],
  ])
    await page.mouse.click(x, y);
  await button("Plane settings").click();
  await button("Look at plane").waitFor();
  await page.keyboard.press("Escape");
  await page.mouse.move(350, 300);
  await page.mouse.down({ button: "right" });
  await planes.waitFor();
  await page.mouse.up({ button: "right" });
  await button("Look at plane").waitFor();
  assert.equal(errors.length, 0);
  const phone = await b.newPage({
    viewport: { width: 384, height: 824 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  phone.setDefaultTimeout(timeoutMs);
  phone.on("pageerror", (e) => errors.push(e));
  await phone.goto(url);
  await phone.waitForSelector(ready);
  const tap = (title) => phone.getByTitle(title, { exact: true }).tap();
  await phone.keyboard.press("a");
  await phone.locator(".stage.plane").waitFor();
  await tap("Drawing palette");
  await tap("Plane: XY");
  const toolsMobile = await phone.locator(".palette").boundingBox();
  const planesMobile = await phone.locator(".planePicker").boundingBox();
  assert(planesMobile.y >= toolsMobile.y + toolsMobile.height);
  assert(planesMobile.y + planesMobile.height <= phone.viewportSize().height);
  assert(
    planesMobile.x >= 0 &&
      planesMobile.x + planesMobile.width <= phone.viewportSize().width,
  );
  await tap("Done");
  await tap("Toggle sidebar");
  await checkBuild(phone);
  await tap("Use View");
  await phone.locator("aside").waitFor({ state: "hidden" });
  const mobile = await phone.context().newCDPSession(phone);
  const swipe = async () => {
    for (const [type, x] of [
      ["touchStart", 110],
      ["touchMove", 200],
      ["touchEnd", 0],
    ])
      await mobile.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x ? [{ x, y: 180 }] : [],
      });
  };
  const before = db.get(id).strokes.length;
  await swipe();
  assert.equal(db.get(id).strokes.length, before);
  const savedMobile = () =>
    phone.waitForResponse((r) => r.request().method() === "PUT");
  const penSave = savedMobile();
  for (const [type, x] of [
    ["mousePressed", 100],
    ["mouseMoved", 200],
    ["mouseReleased", 200],
  ])
    await mobile.send("Input.dispatchMouseEvent", {
      type,
      pointerType: "pen",
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      x,
      y: 350,
      force: 0.5,
    });
  assert.equal((await penSave).status(), 200);
  await phone.setViewportSize({ width: 824, height: 384 });
  await tap("Finger drawing");
  await phone.locator('.finger[aria-pressed="true"]').waitFor();
  const touchSave = savedMobile();
  await swipe();
  assert.equal((await touchSave).status(), 200);
  assert.equal(db.get(id).strokes.length, before + 2);
  await phone.close();
  await page.keyboard.press("Escape");
  await page
    .locator(".planePicker,.palette-shield")
    .first()
    .waitFor({ state: "hidden" });
  await page.waitForFunction(
    (count) =>
      document.querySelectorAll('button[title="Recall drawing view"]')
        .length === count,
    before + 2,
  );
  const editor = page.getByLabel("Annotation text");
  await page.keyboard.press("Enter");
  await editor.fill("Cancel me");
  await page.keyboard.press("Escape");
  assert.equal((await read()).annotations.length, 0);
  await page.keyboard.press("Enter");
  await editor.fill("Check clearance");
  await saved(() => page.keyboard.press("Enter"));
  const [note] = (await read()).annotations;
  assert.equal(note.text, "Check clearance");
  assert.equal(note.strokes.length, before + 2);
  await call("propose", {
    sketch: id,
    annotation: note.id,
    label: "Linked feedback",
    parts: first.parts,
  });
  assert.equal((await read()).proposals.at(-1).annotation, note.id);
  await button("Check clearance").dblclick();
  await editor.fill("Adjust clearance");
  await saved(() => page.keyboard.press("Enter"));
  await button("Add marks").click();
  await page.keyboard.press("s");
  await saved(() => draw(240, 190, 490, 320));
  await page.keyboard.press("Enter");
  assert.equal((await read()).annotations[0].strokes.length, before + 3);
  await button("Number markers").click();
  await button("Toggle annotation visibility").click();
  await button("Undo (Ctrl Z)").click();
  assert.equal((await read()).annotations[0].strokes.length, before + 3);
  await button("Toggle annotation").click();
  await saved(() => page.getByLabel("Move mark").last().selectOption(""));
  assert.equal((await read()).annotations[0].strokes.length, before + 2);
  await saved(() => button("Resolve annotation").click());
  assert.equal((await read()).annotations[0].status, "resolved");
  await saved(() => page.keyboard.press("z"));
  assert.equal((await read()).annotations[0].status, "open");
  await button("Adjust clearance").click();
  await saved(() => page.keyboard.press("Delete"));
  assert.equal((await read()).strokes.length, 1);
  await saved(() => page.keyboard.press("z"));
  page.once("dialog", (dialog) => dialog.accept());
  await saved(() => button("Clear sketch marks").click());
  assert.equal((await read()).strokes.length, 0);
  await saved(() => page.keyboard.press("z"));
  await page.reload();
  await page.waitForSelector(ready);
  await page.keyboard.press("n");
  await button("Adjust clearance").waitFor();
  assert.equal((await read()).annotations[0].id, note.id);
  assert.equal(errors.length, 0);
  console.log(
    "Passed: surface, anchored plane, edit, view, measurement, undo/redo, persistence, MCP screenshot, geometry and agent layer",
  );
} finally {
  await b?.close();
  await client.close();
  server.kill();
  rmSync(process.env.MARKUP_DIR, { recursive: true });
}
