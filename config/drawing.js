// Browser and storage share these limits so existing sketches remain readable
// even when the visible palette changes.
export const limits = {
  minWidth: 1,
  maxWidth: 16,
  labelLength: 250,
  nameLength: 80,
  proposalPoints: 5000,
  revisionNameLength: 100,
};
export const colors = {
  Coral: "#ff537b",
  Amber: "#ffb04b",
  Mint: "#70f4ce",
  Blue: "#5cb7ff",
  Violet: "#ad8aff",
  White: "#ffffff",
  Lemon: "#f8ec65",
  Cyan: "#38e4ff",
  Rose: "#ff85dc",
  Lime: "#b2ed59",
  Peach: "#ff946c",
  Lavender: "#c5bfff",
};
export const annotationStyle = {
  markerRadius: 11,
  markerFont: "600 12px system-ui",
  markerText: "#191622",
  highlightWidth: 3,
  editorGap: 12,
};
export const widths = [2, 4, 8, 12];
export const brush = {
  tool: "select",
  pencil: "surface",
  color: colors.Coral,
  width: 4,
};
export const pencils = ["plane", "surface", "view"];
export const input = {
  popupInsetPx: 210,
  holdMs: 380,
  hintMs: 2700,
  tapSlopPx: 6,
  offsetMmPerPixel: 0.5,
  sampleStepPx: 3,
  eraseStepPx: 6,
  eraseRadiusPx: 10,
  editRadiusPx: 20,
  radiansPerPixel: 0.012,
  minFalloffSamples: 4,
  falloffFraction: 0.24,
  depthBreakPx: 32,
  measurementDecimals: 2,
};
export const icons = {
  small: 14,
  section: 15,
  button: 16,
  palette: 18,
  logo: 22,
  empty: 23,
};
