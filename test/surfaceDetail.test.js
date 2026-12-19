import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { detailCamera } from "../src/scene/surfaceDetail.js";

const stroke = {
  points: [
    [0, -1, 0],
    [0, 1, 0],
  ],
};
const x = new Vector3(1, 0, 0);
const z = new Vector3(0, 0, 1);

test("face detail fits the square crop without moving the drawing camera", () => {
  const camera = new PerspectiveCamera();
  camera.position.set(1, 0, 3);
  camera.lookAt(0, 0, 0);
  for (const aspect of [0.5, 2]) {
    const view = detailCamera(stroke, [x, x], camera, 4, aspect);
    assert(view.position.clone().normalize().equals(x));
    view.updateMatrixWorld();
    const top = new Vector3(0, 1, 0).project(view);
    assert(Math.abs(top.y) < Math.min(1, aspect));
  }
  assert.deepEqual(camera.position.toArray(), [1, 0, 3]);
});

test("a corner keeps the direction from the mark to the viewer", () => {
  const camera = new PerspectiveCamera();
  camera.position.set(1, 0, 3);
  const view = detailCamera(stroke, [x, z], camera, 4, 1);
  assert(
    view.position.normalize().distanceTo(camera.position.normalize()) < 1e-8,
  );
});
