import { vec as v } from "./scene/geometry.js";
import { input } from "../config/drawing.js";
import { mmPerMetre } from "../shared/units.js";
export function snap(points, end) {
  if (points.length < 2) return points;
  const delta = v(end).sub(v(points.at(-1)));
  return points.map((p, i) =>
    v(p)
      .addScaledVector(delta, i / (points.length - 1))
      .toArray(),
  );
}
export function reshape(stroke, index, delta, angle, axis) {
  const { points, anchored = [] } = stroke;
  const center = v(points[index]);
  return points.map((point, i) => {
    if (anchored.includes(i)) return point;
    const distance =
      Math.abs(i - index) /
      Math.max(input.minFalloffSamples, points.length * input.falloffFraction);
    const weight = Math.exp(-distance * distance);
    return angle
      ? v(point)
          .sub(center)
          .applyAxisAngle(axis, angle * weight)
          .add(center)
          .toArray()
      : v(point).addScaledVector(delta, weight).toArray();
  });
}
export const distance = (points) =>
  `${(v(points[0]).distanceTo(v(points.at(-1))) * mmPerMetre).toFixed(input.measurementDecimals)} mm`;
