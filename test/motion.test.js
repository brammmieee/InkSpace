import test from "node:test";
import assert from "node:assert/strict";
import { Group, AnimationClip, VectorKeyframeTrack, Vector3 } from "three";
import { assemblyMotions } from "../src/scene/motion.js";

test("joint travel is bounded, moves children and restores the exported pose", () => {
  const root = new Group(),
    arm = new Group(),
    tip = new Group();
  root.add(arm);
  arm.add(tip);
  tip.position.x = 1;
  arm.userData.inkSpaceJoint = {
    type: "hinge",
    axis: [0, 0, 2],
    min: -45,
    max: 90,
  };
  tip.userData.inkSpaceJoint = {
    type: "slider",
    axis: [1, 0, 0],
    min: 0,
    max: 50,
  };
  root.userData.inkSpaceJoint = {
    ...tip.userData.inkSpaceJoint,
    axis: [0, 0, 0],
  };
  const motions = assemblyMotions(root, []);
  assert.equal(motions.length, 2);
  const hinge = motions[0].start();
  hinge.seek(15);
  hinge.seek(120);
  assert(
    tip.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, 1, 0)) <
      1e-10,
  );
  hinge.reset();
  const slide = motions[1].start();
  slide.seek(50);
  assert.equal(tip.position.x, 1.05);
  slide.reset();
  assert.equal(tip.getWorldPosition(new Vector3()).x, 1);
});

test("GLB clips scrub backwards from the last frame and reset", () => {
  const root = new Group();
  root.position.x = 4;
  const clip = new AnimationClip("Lift", 1, [
    new VectorKeyframeTrack(".position", [0, 1], [0, 0, 0, 0, 2, 0]),
  ]);
  const pose = assemblyMotions(root, [clip])[0].start();
  pose.seek(1);
  assert.equal(root.position.y, 2);
  pose.seek(0.25);
  assert.equal(root.position.y, 0.5);
  pose.reset();
  assert.deepEqual(root.position.toArray(), [4, 0, 0]);
});
