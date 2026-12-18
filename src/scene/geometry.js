import { Vector3 } from "three";
export const vec = (point) => new Vector3(...point);
export const dispose = (o) => {
  o.geometry?.dispose();
  for (const m of [o.material].flat()) m?.dispose();
};
