import { AnimationMixer, LoopOnce, MathUtils, Vector3 } from "three";

// All poses are absolute relative to the exported rest pose. Only one
// motion is active; coordinated mechanisms use a single multi-node clip.
export function assemblyMotions(root, clips) {
  const motions = [];
  for (const clip of clips) {
    if (!Number.isFinite(clip.duration) || clip.duration <= 0) continue;
    motions.push({
      name: clip.name || `Motion ${motions.length + 1}`,
      min: 0,
      max: clip.duration,
      unit: "s",
      start() {
        const mixer = new AnimationMixer(root);
        const action = mixer.clipAction(clip).setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
        return {
          seek(time) {
            action.reset().play();
            mixer.setTime(time);
          },
          reset() {
            mixer.stopAllAction();
            mixer.uncacheRoot(root);
          },
        };
      },
    });
  }
  root.traverse((node) => {
    const joint = node.userData.inkSpaceJoint;
    if (!joint) return;
    const { type, name, axis, min, max } = joint;
    if (
      !["hinge", "slider"].includes(type) ||
      !Array.isArray(axis) ||
      axis.length !== 3 ||
      !axis.every(Number.isFinite) ||
      ![min, max].every(Number.isFinite) ||
      min > 0 ||
      max < 0 ||
      min >= max
    )
      return;
    const direction = new Vector3(...axis);
    if (!Number.isFinite(direction.length()) || !direction.length()) return;
    direction.normalize();
    motions.push({
      name: typeof name === "string" && name ? name : node.name || type,
      min,
      max,
      unit: type === "hinge" ? "°" : "mm",
      start() {
        const position = node.position.clone();
        const rotation = node.quaternion.clone();
        return {
          seek(value) {
            const amount = MathUtils.clamp(value, min, max);
            if (type === "slider")
              node.position
                .copy(position)
                .addScaledVector(direction, amount / 1000);
            else
              node.quaternion
                .setFromAxisAngle(direction, MathUtils.degToRad(amount))
                .multiply(rotation);
          },
          reset() {
            node.position.copy(position);
            node.quaternion.copy(rotation);
          },
        };
      },
    });
  });
  return motions;
}
