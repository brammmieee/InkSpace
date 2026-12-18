import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Vector3 } from "three";
import { snap, reshape, distance } from "../src/strokes.js";
import { toCad, toWorld } from "../shared/units.js";
import { toolByCode, axisByCode, codes } from "../src/shortcuts.js";
import { toolKeys } from "../config/shortcuts.js";
import { validateGlb } from "../server/glb.js";
import { estimatePlane, DrawingPlane } from "../src/scene/DrawingPlane.js";
import { Scene } from "three";

test("plane recall preserves signed offset and original anchor independently", () => {
  const drawing = new DrawingPlane({
    scene: new Scene(),
    size: 1,
    update() {},
    draw() {},
  });
  drawing.setPlane(new Vector3(1, 2, 3), new Vector3(0, 0, -1), "XZ");
  drawing.offsetPlane(-35);
  const saved = drawing.snapshot();
  drawing.offsetPlane(20);
  drawing.recall({ plane: saved });
  assert.deepEqual(drawing.snapshot(), saved);
  assert.equal(drawing.grid.position.z, 3.035);
});
test("legacy plane estimates use the stroke or saved camera for a line", () => {
  const view = { eye: [0, 0, 1], target: [0, 0, 0] };
  const points = [
    [0, 0, 0],
    [1, 0, 0],
  ];
  assert.deepEqual(estimatePlane({ points, view }).normal, view.eye);
  points.push([1, 0, 1]);
  assert.equal(Math.abs(estimatePlane({ points, view }).normal[1]), 1);
});

test("CAD proposals round-trip through glTF metres and report microns", () => {
  const point = [-20, 30, 40];
  assert.deepEqual(toWorld(point), [-0.02, 0.04, -0.03]);
  assert.deepEqual(toCad(toWorld(point)), point);
  assert.equal(toCad([0.00123456, 0, 0])[0], 1.235);
});
test("physical shortcuts are unique across tools, views and actions", () => {
  const bindings = [
    ...Object.keys(toolByCode),
    ...Object.keys(axisByCode),
    ...Object.values(codes),
  ];
  assert.equal(new Set(bindings).size, bindings.length);
  assert.equal(Object.keys(toolByCode).length, Object.keys(toolKeys).length);
});
test("incomplete GLB files are rejected before parsing geometry", () => {
  assert.throws(() => validateGlb(Buffer.alloc(4)), /GLB 2.0/);
  const header = Buffer.alloc(20);
  header.write("glTF");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length, 8);
  header.writeUInt32LE(100, 12);
  assert.throws(() => validateGlb(header), /Truncated/);
});

test("endpoint snap interpolates depth, preserving anchored ends on reshaping", () => {
  const points = snap(
    [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ],
    [2, 0, 2],
  );
  assert.deepEqual(points, [
    [0, 0, 0],
    [1, 0, 1],
    [2, 0, 2],
  ]);
  const updated = reshape(
    { points, anchored: [0, 2] },
    1,
    new Vector3(0, 1, 0),
  );
  assert.deepEqual(updated, [
    [0, 0, 0],
    [1, 1, 1],
    [2, 0, 2],
  ]);
  assert.equal(
    distance([
      [0, 0, 0],
      [0, 0.03, 0.04],
    ]),
    "50.00 mm",
  );
});
test("revision isolation, last edit, concurrent updates, proposal separation", async (t) => {
  process.env.MARKUP_DIR = mkdtempSync(join(tmpdir(), "inkspace-"));
  t.after(() => rmSync(process.env.MARKUP_DIR, { recursive: true }));
  const db = await import("../store.js");
  const data = Buffer.from('{"meshes":[{}],"buffers":[]}');
  const glb = Buffer.concat([Buffer.alloc(20), data]);
  glb.write("glTF");
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(data.length, 12);
  const a = db.addRevision("a", glb),
    b = db.addRevision("b", glb);
  assert.equal(db.catalog().active, a);
  db.proposals(b, () => [{ label: "test" }]);
  assert.equal(db.catalog().active, a);
  db.save(b, { version: 0, strokes: [] });
  assert.equal(db.catalog().active, b);
  assert.equal(db.get(b).proposals.length, 1);
  assert.throws(() => db.save(b, { version: 0, strokes: [] }), /another tab/);
  assert.throws(() => db.get("../project"));
  assert.equal(db.get(a).version, 0);
});
