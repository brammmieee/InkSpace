import * as T from "three";
import { snapshot } from "../../config/scene.js";

export function detailCamera(stroke, normals, camera, size, aspect) {
  const points = stroke.points.map((p) => new T.Vector3(...p));
  const center = new T.Box3().setFromPoints(points).getCenter(new T.Vector3());
  const towardEye = camera.isOrthographicCamera
    ? camera.getWorldDirection(new T.Vector3()).negate()
    : camera.position.clone().sub(center).normalize();
  const direction = new T.Vector3();
  for (const n of normals) direction.add(n);
  direction.normalize();
  // A corner or compound curve has no single useful face normal.
  if (!direction.lengthSq() || normals.some((n) => n.dot(direction) < 0.8))
    direction.copy(towardEye);
  const radius = Math.max(
    size * 0.005,
    points.reduce((r, p) => Math.max(r, p.distanceTo(center)), 0) * 1.8,
  );
  const h = radius / Math.min(1, aspect);
  const view = new T.OrthographicCamera(
    -h * aspect,
    h * aspect,
    h,
    -h,
    0,
    4 * size,
  );
  view.position.copy(center).addScaledVector(direction, 2 * size);
  view.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  if (Math.abs(view.up.dot(direction)) > 0.98)
    view.up.crossVectors(
      direction,
      new T.Vector3(1, 0, 0).applyQuaternion(camera.quaternion),
    );
  view.lookAt(center);
  return view;
}

export function surfaceDetail(viewport, stroke, normals) {
  const { renderer, canvas, scene, camera, size, visible, ink } = viewport;
  const view = detailCamera(
    stroke,
    normals,
    camera,
    size,
    canvas.width / canvas.height,
  );
  const touched = new Set(stroke.parts);
  const excluded = [
    ...visible.filter((m) => !touched.has(m.userData.info.id)),
    ...ink.children.filter((m) => m.userData.stroke?.id !== stroke.id),
  ];
  // Disable just the draw layer so nested meshes can still be rendered.
  const masks = excluded.map((m) => m.layers.mask);
  try {
    for (const m of excluded) m.layers.disableAll();
    renderer.render(scene, view);
    const image = document.createElement("canvas");
    const side = Math.min(canvas.width, canvas.height);
    image.width = image.height = Math.min(768, side);
    const ctx = image.getContext("2d");
    ctx.fillStyle = snapshot.background;
    ctx.fillRect(0, 0, image.width, image.height);
    ctx.drawImage(
      canvas,
      (canvas.width - side) / 2,
      (canvas.height - side) / 2,
      side,
      side,
      0,
      0,
      image.width,
      image.height,
    );
    return image.toDataURL("image/jpeg", snapshot.quality);
  } finally {
    excluded.forEach((m, i) => {
      m.layers.mask = masks[i];
    });
  }
}
