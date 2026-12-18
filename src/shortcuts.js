import { keys, toolKeys, viewKeys, numpad } from "../config/shortcuts.js";

function physicalKey(label) {
  if (/^[A-Z]$/.test(label)) return `Key${label}`;
  if (/^\d$/.test(label)) return `Digit${label}`;
  return label;
}
const codesFor = (labels) =>
  Object.fromEntries(
    Object.entries(labels).map(([name, label]) => [name, physicalKey(label)]),
  );
const invert = (map) =>
  Object.fromEntries(Object.entries(map).map(([name, code]) => [code, name]));
export const codes = codesFor(keys);
export const toolCodes = codesFor(toolKeys);
export const toolByCode = invert(toolCodes);
export const axisByCode = invert(codesFor(viewKeys));
for (const name of Object.keys(viewKeys))
  axisByCode[`Numpad${numpad[name]}`] = name;
export const padProjection = `Numpad${numpad.projection}`;
export const padSelection = `Numpad${numpad.selection}`;
