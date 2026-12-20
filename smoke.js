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
  const device = { id: crypto.randomUUID(), platform: "Android", build: false };
  const linked = {
    supportsChat: true,
    canChat: true,
    devices: [device],
    local: true,
    agent: "OpenCode",
    link: { id: "fixture", title: "Test" },
  };
  const builds = [];
  const prompts = [];
  await page.route("**/api/build/chat*", (route) => {
    if (new URL(route.request().url()).searchParams.has("cursor"))
      return route.fulfill({
        json: {
          messages: [{ id: "old", role: "user", text: "Older question" }],
        },
      });
    if (route.request().method() === "POST") {
      prompts.push(route.request().postDataJSON());
      return route.fulfill({ json: linked });
    }
    return route.fulfill({
      json: {
        older: "fixture",
        messages: [
          { role: "user", id: "request", text: "**Example request**" },
          {
            role: "assistant",
            id: "answer",
            text: [
              "## Example reply",
              "",
              "- [x] ~~Done~~",
              "",
              "> *Quote* and `code`",
              "",
              "| Part | Count |",
              "| --- | ---: |",
              "| Bracket | 2 |",
              "",
              "```js",
              "const example = 'some long text to scroll '.repeat(40);",
              "```",
              "",
              "Force $F=ma$.[^1]",
              "",
              "[Docs](https://example.org) [Unsafe](javascript:alert(1))",
              "![Diagram](https://example.org/diagram.png)",
              "",
              "<details><summary>More</summary>Text</details><script>alert(1)</script>",
              "",
              "[^1]: Footnote text",
            ].join("\n"),
          },
        ],
      },
    });
  });
  await page.route("**/api/build/device", (route) => {
    const body = route.request().postDataJSON();
    assert.equal(body.id, device.id);
    assert.equal(body.session, linked.link.id);
    device.build = body.enabled;
    return route.fulfill({ json: linked });
  });
  await page.route("**/api/build", (route) => route.fulfill({ json: linked }));
  await page.route("**/api/build/start", (route) => {
    builds.push(route.request().postDataJSON());
    return route.fulfill({ json: linked });
  });
  await page.goto(url);
  const button = (title) => page.locator(`button[title="${title}"]`);
  const ready = 'button[title="Drawing palette"]:enabled';
  await page.waitForSelector(ready);
  await page.mouse.click(65, 10, { button: "right" });
  await button("Mint").click();
  await button("8 px").click();
  await button("Surface").click();
  assert.equal(await page.locator(".palette").count(), 0);
  await page.waitForSelector(".drawer-rail");
  const drawer = (p, name) =>
    p.locator(`.drawer-rail button[aria-controls="drawer-${name}"]`);
  assert.equal(await page.locator(".drawer-panels").isVisible(), false);
  const checkProject = async (browserPage) => {
    const header = browserPage.locator("aside header");
    await header.waitFor();
    assert(
      await header.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 210,
      ),
    );
  };
  await drawer(page, "Project").click();
  await checkProject(page);
  assert.equal(await page.locator(".session-choice").isVisible(), false);
  await drawer(page, "Connection").click();
  await page.locator(".session-choice").waitFor();
  await drawer(page, "Review").click();
  assert.equal(await page.locator("aside header").isVisible(), false);
  assert.equal(await page.locator("aside .build").count(), 0);
  const checkBuild = async (browserPage) => {
    const row = browserPage.locator(".quick-build .build");
    await row.waitFor();
    assert(await row.evaluate((el) => el.scrollWidth <= el.clientWidth));
  };
  assert.deepEqual(
    await page
      .locator(".drawer-rail button")
      .evaluateAll((nodes) => nodes.map((el) => el.getAttribute("aria-label"))),
    [
      "Project",
      "Camera",
      "Outliner",
      "Review",
      "OpenCode",
      "Chat",
      "Settings",
    ].map((name) => "Toggle " + name),
  );
  await drawer(page, "Chat").click();
  await page.getByText("Example reply").waitFor();
  const log = page.getByRole("log");
  await log.evaluate((el) => (el.scrollTop = 0));
  await log.getByText("Older question").waitFor();
  await page.getByTitle("Refresh chat").click();
  await log.getByText("Older question").waitFor();
  for (const selector of [
    "h2",
    "strong",
    "li input:checked",
    "del",
    "blockquote em",
    "table td",
    "pre code.language-js",
    ".katex",
    "details summary",
  ]) {
    assert(await log.locator(selector).count(), selector);
  }
  assert.equal(
    await log.locator("script,img,a[href^='javascript:']").count(),
    0,
  );
  assert.equal(
    await log.locator("a[href='https://example.org']").getAttribute("rel"),
    "noopener noreferrer",
  );
  const beforeFootnote = page.url();
  const footnote = log.locator("sup a").first();
  assert(
    await footnote.evaluate((a) => !!document.getElementById(a.hash.slice(1))),
  );
  await footnote.click();
  assert.equal(page.url(), beforeFootnote);
  assert(await log.evaluate((el) => el.scrollWidth === el.clientWidth));
  const drawerWidth = async () =>
    (await page.locator(".drawer-panels").boundingBox()).width;
  const grip = page.getByRole("separator", { name: "Resize drawers" });
  assert.equal(await drawerWidth(), 480);
  const gripBox = await grip.boundingBox();
  const gripY = gripBox.y + gripBox.height / 2;
  await page.mouse.move(gripBox.x + 7, gripY);
  await page.mouse.down();
  await page.mouse.move(gripBox.x - 93, gripY, { steps: 5 });
  await page.mouse.up();
  assert.equal(await drawerWidth(), 580);
  await grip.press("ArrowRight");
  assert.equal(await drawerWidth(), 564);
  await drawer(page, "Chat").click();
  assert.equal(await page.locator(".drawer-panels").isVisible(), false);
  await drawer(page, "Chat").click();
  assert.equal(await drawerWidth(), 564);
  await grip.dblclick();
  assert.equal(await drawerWidth(), 480);
  const promptBox = page.getByLabel("Chat prompt");
  await promptBox.fill("First");
  await promptBox.press("Control+Enter");
  await page.waitForFunction(
    () => document.querySelector(".chat-panel textarea")?.value === "",
  );
  await promptBox.fill("Next");
  await page.getByRole("button", { name: "Queue", exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector(".chat-panel textarea")?.value === "",
  );
  assert.deepEqual(prompts, [
    { id: "fixture", text: "First", delivery: "steer" },
    { id: "fixture", text: "Next", delivery: "queue" },
  ]);
  assert.equal(builds.length, 0);
  await drawer(page, "Review").click();
  assert.equal(await drawerWidth(), 300);
  if (process.env.SMOKE_MOTION) {
    await drawer(page, "Camera").click();
    await page.getByText("Preview motion", { exact: true }).click();
    const position = page.getByLabel("Motion position");
    await position.press("End");
    await page.locator(".motion output").getByText("50 mm").waitFor();
    await button("Play motion").click();
    await button("Pause motion").click();
    await button("Exit motion and restore model").click();
    await drawer(page, "Review").click();
  }
  const send = async (action) => {
    await Promise.all([page.waitForResponse("**/api/build/start"), action()]);
  };
  await send(() => page.keyboard.press("Control+Enter"));
  await button("Open Build").click();
  await page.getByLabel("Build instructions").fill("sidebar test");
  await checkBuild(page);
  assert.equal(await button("Toggle sidebar").count(), 0);
  assert.equal(await button("Close drawer").count(), 0);
  await button("Close Build").click();
  await page.keyboard.press("n");
  await page.locator(".drawer-rail").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".build").count(), 0);
  await button("Open Build").click();
  assert.equal(
    await page.getByLabel("Build instructions").inputValue(),
    "sidebar test",
  );
  await page.keyboard.press("Escape");
  await page.locator(".quick-build").waitFor({ state: "hidden" });
  assert.equal(builds.length, 1);
  await send(() => page.keyboard.press("Control+Enter"));
  await page.keyboard.press("n");
  await button("Open Build").click();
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
  for (const name of ["Settings", "Review", "Camera", "Outliner"]) {
    const section = drawer(page, name);
    if ((await section.getAttribute("aria-expanded")) === "false")
      await section.click();
    await section.click();
    assert.equal(await section.getAttribute("aria-expanded"), "false");
    await section.click();
    assert.equal(await section.getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator(".drawer-section:visible").count(), 1);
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
    parseInt(await page.locator("aside footer").textContent());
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
  await drawer(page, "Review").click();
  await button("Proposals").click();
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
  await drawer(page, "Review").click();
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
  await drawer(page, "Camera").click();
  await button("Reset view").click();
  const image = page.waitForEvent("download");
  await button("Save image").click();
  assert.equal((await image).suggestedFilename(), "InkSpace.jpg");
  if (process.env.SCREENSHOT)
    await page.screenshot({ path: process.env.SCREENSHOT });
  await page.reload();
  await page.waitForSelector(ready);
  await page.waitForSelector(".drawer-rail");
  assert.equal(await button("Recall drawing view").count(), 4);
  assert.equal((await read()).strokes.length, 4);
  const second = await b.newPage();
  // Remote viewers require the pairing cookie even for Chrome's manifest fetch.
  await second
    .context()
    .addCookies([{ name: "fixture", value: "paired", url }]);
  const manifest = second.waitForRequest("**/manifest.webmanifest");
  await second.goto(url);
  const chrome = await second.context().newCDPSession(second);
  const { data } = await chrome.send("Page.getAppManifest");
  const app = JSON.parse(data);
  assert.equal(app.name, "InkSpace");
  assert.equal(app.display, "standalone");
  assert(app.icons.length >= 2);
  for (const icon of app.icons)
    assert.match(icon.src, /^data:image\/png;base64,/);
  assert.match(
    (await (await manifest).headerValue("cookie")) || "",
    /fixture=paired/,
  );
  assert.equal(await button("Devices").isVisible(), false);
  await page.getByRole("button", { name: "Toggle Settings" }).click();
  await page.getByLabel("Theme", { exact: true }).waitFor();
  await button("Keyboard shortcuts").waitFor();
  await button("Full screen").click();
  await button("Exit full screen").click();
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.locator('#project-settings [title="Full screen"]').waitFor();
  await page.getByText("Updates & reload").click();
  await button("Reload InkSpace").waitFor();
  await button("Devices").click();
  const permission = page.locator(".build-access input").first();
  await permission.click();
  await page.waitForFunction(
    () => document.querySelector(".build-access input").checked,
  );
  await permission.click();
  await page.waitForFunction(
    () => !document.querySelector(".build-access input").checked,
  );
  await page.waitForFunction(
    () => document.querySelectorAll(".device").length === 2,
  );
  await button("Close devices").click();
  await page.getByRole("button", { name: "Toggle Settings" }).click();
  await second.waitForSelector(ready);
  await drawer(second, "Review").click();
  await drawer(page, "Review").click();
  await saved(() => button("Delete stroke").last().click());
  await second.waitForFunction(
    () =>
      document.querySelectorAll('button[title="Recall drawing view"]')
        .length === 3,
  );
  await second.getByRole("button", { name: "Toggle Settings" }).click();
  await second.getByText("Updates & reload").click();
  await second.getByTitle("Check for updates").click();
  await second.getByText("Up to date", { exact: true }).waitFor();
  const revision = second.url();
  const next = readFileSync("dist/index.html", "utf8").replace(
    await second.locator('meta[name="inkspace-ui"]').getAttribute("content"),
    "new-version",
  );
  await second.route("**/index.html", (route) =>
    route.fulfill({ contentType: "text/html", body: next }),
  );
  await second.getByTitle("Check for updates").click();
  const refresh = second.getByTitle("Reload to update");
  await refresh.waitFor();
  assert.equal(second.url(), revision);
  await Promise.all([second.waitForEvent("load"), refresh.click()]);
  await second.waitForSelector(ready);
  assert.equal(second.url(), revision);
  await second.close();
  await page.locator("input[type=file]").setInputFiles(process.argv[2]);
  // The old canvas stays ready while the next sketch is being fetched.
  await page.waitForFunction(
    (id) => location.hash.slice(1) !== id && !!location.hash,
    id,
  );
  await page.waitForSelector(ready);
  await drawer(page, "Camera").click();
  const compared = page.url();
  await button("Compare revisions").click();
  const divider = page.getByRole("slider", { name: "Comparison divider" });
  await divider.press("ArrowRight");
  assert.equal(await divider.getAttribute("aria-valuenow"), "55");
  await button("Close comparison").click();
  assert.equal(page.url(), compared);
  assert.equal((await read()).sketch, id);
  await drawer(page, "Project").click();
  await page.getByLabel("Model revision").selectOption(db.get(id).revision);
  await page.waitForFunction((id) => location.hash.slice(1) === id, id);
  await page.waitForSelector(ready);
  await drawer(page, "Review").click();
  await button("Recall drawing view").first().waitFor();
  assert.equal(await button("Recall drawing view").count(), 3);
  await drawer(page, "Review").click();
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
  const scrub = page.locator("button.plane-offset");
  await scrub.hover();
  await page.mouse.wheel(0, -100);
  await page.getByLabel("Plane offset 1 mm", { exact: true }).waitFor();
  await page.mouse.down();
  await page.mouse.move(
    ...(await scrub.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.x + r.width / 2 + 20, r.y + r.height / 2];
    })),
  );
  await page.mouse.up();
  await page.getByLabel("Plane offset 11 mm", { exact: true }).waitFor();
  await scrub.click();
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
  await drawer(page, "Review").click();
  await button("Recall drawing view").last().click();
  await page.locator(".stage.plane").waitFor();
  assert.equal(await button("Plane settings").count(), 0);
  await button("Drawing palette").click();
  assert.equal(await button("Plane: XY").getAttribute("aria-pressed"), "true");
  assert.equal(await scrub.innerText(), "40 mm");
  await page.keyboard.press("Escape");
  assert(a.points.every((p) => Math.abs(p[1] - a.view.target[1]) < 1e-6));
  const gridView = () =>
    page.screenshot({ clip: { x: 140, y: 150, width: 550, height: 310 } });
  const grid = await gridView();
  await page.keyboard.press("e");
  await page.locator(".stage.erase").waitFor();
  assert(
    grid.equals(await gridView()),
    "Eraser keeps the drawing grid visible",
  );
  assert.equal(await scrub.innerText(), "40 mm");
  await page.keyboard.press("e");
  await page.locator(".stage.plane").waitFor();
  assert.equal(await scrub.innerText(), "40 mm");
  await page.keyboard.press("Escape");
  await page.locator(".stage.select").waitFor();
  await page.keyboard.press("e");
  assert.equal(await scrub.count(), 0);
  assert(!grid.equals(await gridView()), "Eraser keeps a hidden grid hidden");
  await page.keyboard.press("e");
  await drawer(page, "Camera").click();
  await button("Reset view").click();
  const beforeDepth = db.get(id).version;
  await page.keyboard.press("f");
  await page.keyboard.press("f");
  await page.mouse.click(565, 442);
  await button("Drawing palette").click();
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
    await button("Align plane to camera").getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await scrub.innerText(), "20 mm");
  assert.equal(
    db.get(id).version,
    beforeDepth,
    "Depth and offset do not draw strokes",
  );
  const toolBounds = await page.locator(".palette").boundingBox();
  const planeBounds = await planes.boundingBox();
  assert(planeBounds.height <= toolBounds.height);
  assert(planeBounds.x + planeBounds.width <= toolBounds.x + toolBounds.width);
  assert(planeBounds.x >= toolBounds.x + 280);
  assert.equal(await planes.locator("button").first().innerText(), "");
  await button("Plane: XZ").click();
  assert.equal(await button("Plane: XZ").getAttribute("aria-pressed"), "true");
  await button("3D plane").hover();
  await page.mouse.down();
  await page.locator(".palette .planePicker").waitFor();
  await planes.waitFor();
  await page.mouse.up();
  await button("Plane: Face").click();
  await page.mouse.click(565, 442);
  await button("Drawing palette").click();
  await button("Look at plane").waitFor();
  await button("Plane: 3 points").click();
  for (const [x, y] of [
    [565, 442],
    [405, 427],
    [480, 261],
  ])
    await page.mouse.click(x, y);
  await button("Drawing palette").click();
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
  let choice = linked.link;
  const mobileStatus = () => ({
    supportsChat: true,
    canChat: !!device.chat,
    canSwitch: device.build,
    local: false,
    remote: device.build,
    device: device.id,
    agent: linked.agent,
    link: device.build ? choice : null,
  });
  await phone.route("**/api/build", (route) =>
    route.fulfill({ json: mobileStatus() }),
  );
  const secondSession = { id: "another", title: "Other" };
  await phone.route("**/api/build/sessions", (route) =>
    route.fulfill({ json: { sessions: [linked.link, secondSession] } }),
  );
  await phone.route("**/api/build/choose", (route) => {
    assert.equal(route.request().postDataJSON().id, secondSession.id);
    choice = secondSession;
    return route.fulfill({ json: mobileStatus() });
  });
  await phone.route("**/api/build/start", (route) => {
    assert(device.build);
    assert.equal(route.request().postDataJSON().id, secondSession.id);
    assert.equal(route.request().postDataJSON().engine, "SolidCraft");
    assert.equal(route.request().postDataJSON().instruction, "phone test");
    return route.fulfill({ json: mobileStatus() });
  });
  await phone.goto(url);
  await phone.waitForSelector(ready);
  const tap = (title) => phone.getByTitle(title, { exact: true }).tap();
  assert.equal(
    await phone.getByTitle("Full screen", { exact: true }).isVisible(),
    false,
  );
  await drawer(phone, "Settings").tap();
  await tap("Full screen");
  await tap("Exit full screen");
  await phone.waitForFunction(() => !document.fullscreenElement);
  await drawer(phone, "Settings").tap();
  // Chrome's toolbar may return after fullscreenchange, leaving the layout
  // viewport taller than the visible portion of the page.
  await phone.evaluate(async () => {
    const vp = window.visualViewport;
    const before = vp.height;
    try {
      Object.defineProperty(vp, "height", {
        configurable: true,
        value: before - 64,
      });
      vp.dispatchEvent(new Event("resize"));
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      for (const dock of document.querySelectorAll(".bottom-bar,.drawer-rail"))
        if (dock.getBoundingClientRect().bottom > vp.height)
          throw Error("Bottom toolbar hidden by browser controls");
    } finally {
      delete vp.height;
      vp.dispatchEvent(new Event("resize"));
    }
  });
  await tap("Drawing palette");
  await tap("3D plane");
  await phone.locator(".stage.plane").waitFor();
  await tap("Plane: XY");
  const toolsMobile = await phone.locator(".palette").boundingBox();
  const planesMobile = await phone.locator(".planePicker").boundingBox();
  assert(planesMobile.y >= toolsMobile.y + 190);
  assert(
    planesMobile.y + planesMobile.height <= toolsMobile.y + toolsMobile.height,
  );
  assert(planesMobile.y + planesMobile.height <= phone.viewportSize().height);
  assert(
    planesMobile.x >= 0 &&
      planesMobile.x + planesMobile.width <= phone.viewportSize().width,
  );
  const mobile = await phone.context().newCDPSession(phone);
  const touchDrag = async (x, y, dx, dy, fingers = 1) => {
    // Use real gesture timing: instant synthetic swipes trigger Chrome's
    // fling cancellation and consume the next tap.
    const now = Date.now() / 1000;
    const points = (x, y) =>
      Array.from({ length: fingers }, (_, id) => ({ id, x: x + id * 90, y }));
    for (const [type, touchPoints, timestamp] of [
      ["touchStart", points(x, y), now - 0.4],
      ["touchMove", points(x + dx, y + dy), now - 0.15],
      ["touchEnd", [], now],
    ])
      await mobile.send("Input.dispatchTouchEvent", {
        type,
        touchPoints,
        timestamp,
      });
  };
  const mobileOffset = phone.locator("button.plane-offset");
  const track = await mobileOffset.boundingBox();
  await touchDrag(track.x + 20, track.y + 20, 60, 0);
  await phone.getByLabel("Plane offset 30 mm", { exact: true }).waitFor();
  await touchDrag(110, 150, 60, 0);
  const canvasView = () =>
    phone.screenshot({ clip: { x: 10, y: 15, width: 360, height: 382 } });
  const rotated = await canvasView();
  await touchDrag(110, 170, 35, 40, 2);
  assert(!rotated.equals(await canvasView()), "Two-finger pan moves the model");
  assert(await phone.locator(".planePicker").isVisible());
  await tap("Reset plane offset");
  await phone.getByLabel("Plane offset 0 mm", { exact: true }).waitFor();
  await touchDrag(track.x + 20, track.y + 20, 60, 0);
  await phone.getByLabel("Plane offset 30 mm", { exact: true }).waitFor();
  await tap("Done");
  await phone.locator(".palette").waitFor({ state: "hidden" });
  assert.equal(await mobileOffset.innerText(), "30 mm");
  await tap("Drawing palette");
  await tap("Eraser");
  await phone.locator(".stage.erase").waitFor();
  assert.equal(await mobileOffset.innerText(), "30 mm");
  await phone.keyboard.press("e");
  await phone.locator(".stage.plane").waitFor();
  await tap("Open Build");
  await phone
    .getByText(`Device ${device.id.slice(0, 8)}`, { exact: true })
    .waitFor();
  await phone
    .locator(".quick-build")
    .getByText(/On your computer/)
    .waitFor();
  await tap("Close Build");
  await phone.locator(".drawer-rail").waitFor();
  assert.equal(await phone.locator(".drawer-resize").isVisible(), false);
  await drawer(phone, "Project").tap();
  await checkProject(phone);
  await phone.touchscreen.tap(15, 105);
  assert.equal(await phone.locator(".drawer-panels").isVisible(), false);
  await drawer(phone, "Review").tap();
  const checkLargeDrawer = async () => {
    const box = await phone.locator(".drawer-panels").boundingBox();
    const rail = await phone.locator(".drawer-rail").boundingBox();
    const toolbar = await phone.locator(".bottom-bar").boundingBox();
    assert.equal(box.x, 8);
    assert.equal(box.y, rail.y);
    assert.equal(box.x + box.width, rail.x - 6);
    assert.equal(box.y + box.height, toolbar.y - 10);
  };
  const closeDrawer = () => phone.locator(".section-toggle:visible").tap();
  await checkLargeDrawer();
  assert.equal(await phone.locator("aside .build").count(), 0);
  device.build = true;
  // Trigger the same server update event as workstation approval.
  assert((await fetch(`${url}/api/active/${id}`, { method: "POST" })).ok);
  await drawer(phone, "Chat").tap();
  await checkLargeDrawer();
  await phone.getByText(/enable Chat in Settings/).waitFor();
  assert.equal(await phone.getByLabel("Chat prompt").count(), 0);
  await closeDrawer();
  await drawer(phone, "Connection").tap();
  await phone.locator(".session-choice").tap();
  await phone.getByLabel("Agent session").selectOption(secondSession.id);
  await phone.getByRole("button", { name: "Connect", exact: true }).tap();
  await phone.getByLabel("Modeling tool").selectOption("SolidCraft");
  await tap("Open Build");
  await phone.getByLabel("Build instructions").fill("phone test");
  await checkBuild(phone);
  await tap("Close Build");
  await tap("Drawing palette");
  await tap("View");
  await phone.locator(".drawer-panels").waitFor({ state: "hidden" });
  assert(await drawer(phone, "Camera").isVisible());
  await tap("Open Build");
  assert.equal(
    await phone.getByLabel("Build instructions").inputValue(),
    "phone test",
  );
  assert.match(
    await phone.locator(".quick-build .build-target").innerText(),
    /SolidCraft/,
  );
  await Promise.all([
    phone.waitForResponse("**/api/build/start"),
    phone
      .locator(".quick-build")
      .getByRole("button", { name: "Build", exact: true })
      .tap(),
  ]);
  await phone.locator(".quick-build").waitFor({ state: "hidden" });
  const swipe = () => touchDrag(110, 180, 90, 0);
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
  for (const width of [384, 360, 320]) {
    await phone.setViewportSize({ width, height: 824 });
    const tools = await phone.locator(".bottom-bar .settings").boundingBox();
    const sidebar = await phone.locator(".drawer-rail").boundingBox();
    assert(
      sidebar.y + sidebar.height <= tools.y,
      `Overlapping docks at ${width}`,
    );
    assert.equal(sidebar.y, 8);
    assert.equal(sidebar.x + sidebar.width, width - 8);
    assert(tools.y + tools.height <= 824 && tools.x + tools.width <= width - 8);
  }
  await phone.setViewportSize({ width: 824, height: 384 });
  await drawer(phone, "Outliner").tap();
  await checkLargeDrawer();
  await closeDrawer();
  assert.equal(
    await phone
      .locator(".drawer-rail")
      .evaluate((el) => el.scrollHeight <= el.clientHeight),
    true,
  );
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
  await drawer(page, "Review").click();
  await button("Check clearance").dblclick();
  await editor.fill("Adjust clearance");
  await saved(() => page.keyboard.press("Enter"));
  await button("Add marks").click();
  await drawer(page, "Review").click();
  await page.keyboard.press("s");
  await saved(() => draw(240, 190, 490, 320));
  await page.keyboard.press("Enter");
  assert.equal((await read()).annotations[0].strokes.length, before + 3);
  await drawer(page, "Review").click();
  await button("Number markers").click();
  await button("Toggle annotation visibility").click();
  await button("Undo (Ctrl Z)").click();
  assert.equal((await read()).annotations[0].strokes.length, before + 3);
  await drawer(page, "Review").click();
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
  await drawer(page, "Review").click();
  await button("Adjust clearance").waitFor();
  assert.equal((await read()).annotations[0].id, note.id);
  const assembly = `<robot name="test"><link name="base"/><link name="arm">
    <visual><geometry><mesh filename="arm.stl"/></geometry></visual></link>
    <joint name="Fold" type="revolute"><parent link="base"/><child link="arm"/>
    <axis xyz="0 0 1"/><limit lower="0" upper="${Math.PI / 2}"/></joint></robot>`;
  const triangle = `solid arm
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 1 0
endloop
endfacet
endsolid arm`;
  await page.locator("input[type=file]").setInputFiles([
    { name: "arm.stl", mimeType: "model/stl", buffer: Buffer.from(triangle) },
    {
      name: "arm.urdf",
      mimeType: "application/xml",
      buffer: Buffer.from(assembly),
    },
  ]);
  await page.waitForFunction((old) => location.hash !== old, "#" + id);
  await page.waitForSelector(ready);
  await drawer(page, "Camera").click();
  await page.getByText("Preview motion", { exact: true }).click();
  await page
    .locator(".motion option")
    .filter({ hasText: "Fold" })
    .waitFor({ state: "attached" });
  await page.getByLabel("Motion position").press("End");
  await page.locator(".motion output").getByText("90 °").waitFor();
  await button("Exit motion and restore model").click();
  await drawer(page, "Camera").click();
  await button("Save animation").click();
  const video = page.waitForEvent("download", { timeout: 20000 });
  await page.getByText("Download animation", { exact: true }).click();
  const download = await video;
  assert.match(download.suggestedFilename(), /^InkSpace\.(webm|mp4)$/);
  assert(readFileSync(await download.path()).length > 1000);
  if (process.env.SMOKE_VIDEO) await download.saveAs(process.env.SMOKE_VIDEO);
  await button("Exit motion and restore model").click();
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
