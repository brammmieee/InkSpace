import * as T from "three";
import { plane } from "../../config/scene.js";
import { mmPerMetre } from "../../shared/units.js";
import { vec, dispose } from "./geometry.js";

// Older sketches lack the construction plane. Use the widest triangle along
// the stroke; a straight line alone cannot determine a unique plane.
export function estimatePlane({ points, view }) {
  const anchor = vec(points[0]);
  const offsets = points.map((point) => vec(point).sub(anchor));
  const longest = (a, b) => (a.lengthSq() > b.lengthSq() ? a : b);
  const baseline = offsets.reduce(longest);
  const normal = offsets
    .map((delta) => new T.Vector3().crossVectors(baseline, delta))
    .reduce(longest);
  const towardEye = vec(view.eye).sub(vec(view.target)).normalize();
  if (normal.length() <= baseline.lengthSq() * plane.minAreaRatio)
    normal.copy(towardEye);
  if (normal.dot(towardEye) < 0) normal.negate();
  return {
    anchor: anchor.toArray(),
    normal: normal.normalize().toArray(),
    kind: "Estimated",
    offsetMm: 0,
  };
}

export class DrawingPlane {
  constructor(viewport) {
    this.viewport = viewport;
    this.picks = [];
  }
  snapshot() {
    return {
      anchor: this.anchor.toArray(),
      normal: this.plane.normal.toArray(),
      kind: this.kind,
      offsetMm: this.planeOffset,
    };
  }
  recall(stroke) {
    const { anchor, normal, kind, offsetMm } =
      stroke.plane ?? estimatePlane(stroke);
    this.setPlane(vec(anchor), vec(normal), kind);
    this.offsetPlane(offsetMm);
    if (kind === "Estimated")
      this.viewport.update({
        hint: "Estimated plane · original plane was not saved",
      });
  }
  planePreset(kind) {
    if (kind === "Auto") return this.setPlane(null);
    if (kind === "Face" || kind === "3 points") {
      this.setPlane(null);
      this.placing = kind;
      this.viewport.update({ placing: kind });
      return;
    }
    const normal = plane.normals[kind];
    this.setPlane(
      this.anchor || this.viewport.controls.target,
      normal ? vec(normal) : undefined,
      kind,
    );
  }
  setPlane(
    point,
    normal = this.viewport.camera.getWorldDirection(new T.Vector3()).negate(),
    kind = "View",
  ) {
    if (this.grid) {
      this.viewport.scene.remove(this.grid);
      dispose(this.grid);
      this.grid = null;
    }
    this.placing = null;
    this.picks = [];
    this.anchor = point?.clone();
    this.kind = point ? kind : "Auto";
    this.planeOffset = 0;
    this.plane = point
      ? new T.Plane().setFromNormalAndCoplanarPoint(
          normal.clone().normalize(),
          point,
        )
      : null;
    if (point) {
      this.grid = new T.GridHelper(
        this.viewport.size,
        plane.divisions,
        plane.gridColor,
        plane.gridColor,
      );
      this.grid.position.copy(point);
      this.grid.quaternion.setFromUnitVectors(
        vec([0, 1, 0]),
        this.plane.normal,
      );
      this.grid.material.transparent = true;
      this.grid.material.opacity = plane.opacity;
      this.grid.material.depthWrite = false;
      this.viewport.scene.add(this.grid);
    }
    this.viewport.update({
      plane: !!point,
      kind: this.kind,
      planeKey: crypto.randomUUID(),
      offsetMm: 0,
      placing: null,
      picks: 0,
    });
    this.viewport.draw();
  }
  offsetPlane(mm) {
    if (!this.plane || !Number.isFinite(mm)) return;
    this.planeOffset = mm;
    this.grid.position
      .copy(this.anchor)
      .addScaledVector(this.plane.normal, mm / mmPerMetre);
    this.plane.setFromNormalAndCoplanarPoint(
      this.plane.normal,
      this.grid.position,
    );
    this.viewport.update({ offsetMm: mm });
    this.viewport.draw();
  }
  facePlane() {
    if (!this.plane) return;
    const n = this.plane.normal.clone();
    if (n.dot(this.viewport.camera.getWorldDirection(new T.Vector3())) > 0)
      n.negate();
    const distance = this.viewport.camera.position.distanceTo(
      this.viewport.controls.target,
    );
    this.viewport.controls.target.copy(this.grid.position);
    this.viewport.camera.position
      .copy(this.viewport.controls.target)
      .addScaledVector(n, distance);
    this.viewport.sync();
  }
  place(hit, face) {
    if (!hit)
      return this.viewport.update({ hint: "Pick a point on the model" });
    if (face) {
      const matrix = new T.Matrix3().getNormalMatrix(hit.object.matrixWorld);
      this.setPlane(
        hit.point,
        hit.face.normal.clone().applyMatrix3(matrix).normalize(),
        "Face",
      );
      return;
    }
    this.picks.push(hit.point);
    if (this.picks.length === 3) {
      const [a, b, c] = this.picks;
      const n = b.clone().sub(a).cross(c.clone().sub(a));
      if (n.length() < this.viewport.size ** 2 * plane.minAreaRatio) {
        this.picks = [];
        this.viewport.update({ hint: "Choose three non-collinear points" });
      } else {
        if (n.dot(this.viewport.camera.getWorldDirection(new T.Vector3())) > 0)
          n.negate();
        this.setPlane(a, n, "3 points");
        return;
      }
    }
    this.viewport.update({ picks: this.picks.length });
    this.viewport.draw();
  }
}
