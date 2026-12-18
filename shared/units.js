export const mmPerMetre = 1000;
export const directionToCad = ([x, y, z]) => [x, -z, y];
const precision = 1000; // MCP reports coordinates to the nearest micron.
export const toCad = (point) =>
  directionToCad(point).map(
    (n) => Math.round(n * mmPerMetre * precision) / precision,
  );
export const toWorld = ([x, y, z]) => [x, z, -y].map((n) => n / mmPerMetre);
