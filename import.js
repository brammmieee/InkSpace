import { readFileSync } from "node:fs";
import { addRevision } from "./store.js";
const [name, model, parts] = process.argv.slice(2);
if (!name || !model)
  throw Error('npm run import -- "Revision name" model.glb [parts.json]');
console.log(
  addRevision(
    name,
    readFileSync(model),
    parts ? JSON.parse(readFileSync(parts)) : {},
  ),
);
