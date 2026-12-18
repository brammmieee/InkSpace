// Absolute distances are glTF metres; ratios are relative to the model diagonal.
export const camera = {
  blankHeight: 2.5,
  fovDegrees: 33,
  initialNear: 0.0001,
  initialFar: 1000,
  initialDirection: [1, 0.43, -0.72],
  minOrbitDistance: 0.001,
  maxOrbitRatio: 20,
  orthoDistanceRatio: 3,
  nearRatio: 1 / 50000,
  farRatio: 100,
  minNearRatio: 1 / 100000,
  orbitNearRatio: 1 / 150,
  frameDistanceRatio: 2.34,
  matchTolerance: 1e-5,
  // A small Z component keeps the top view away from the pole.
  axes: { Front: [0, 0, 1], Right: [1, 0, 0], Top: [0, 1, 1e-6] },
};
export const scene = {
  pixelRatioCap: 1.7,
  accelerationIndexThreshold: 10000,
  selected: 0x8739bc,
  suggested: 0x009890,
  hemisphere: [0xfffaff, 0xbfb5f8, 2],
  lights: [
    { position: [4, 7, 2], intensity: 2.1 },
    { position: [-4, 3, -4], intensity: 1.9 },
    { position: [2, 1, -5], intensity: 1.1 },
  ],
};
export const plane = {
  normals: { XY: [0, 1, 0], XZ: [0, 0, -1], YZ: [1, 0, 0] },
  divisions: 28,
  gridColor: 0xb59af7,
  opacity: 0.17,
  minAreaRatio: 1e-9,
  minRayDot: 0.001,
  maxDistanceRatio: 40,
  anchorTolerance: 0.0001,
};
export const ink = {
  occlusionTolerance: 1e-5,
  dotLength: 1e-7,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -4,
  renderOrder: 10,
  proposal: { color: "#56f7ce", width: 4 },
  pick: { color: "#73f4da", radius: 5 },
  edit: { color: "#fff", radius: 3.4, maxHandles: 32 },
  snap: { color: "#7dffdb", width: 2, radius: 8 },
  label: {
    font: "600 13px system-ui",
    background: "#201a30",
    left: 5,
    right: 6,
    above: 18,
    below: 6,
  },
};
export const snapshot = {
  maxWidth: 1280,
  background: "#363145",
  quality: 0.86,
};
