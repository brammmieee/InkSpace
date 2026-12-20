import fs from "node:fs";
import path from "node:path";
import { homedir } from "node:os";

export const projectRoot = path.resolve(
  process.env.INKSPACE_PROJECTS || path.join(homedir(), "InkSpace"),
);
export function projectEntry(id) {
  if (!/^[a-z0-9-]+-[a-zA-Z0-9]{6}$/.test(id)) return;
  const folder = path.join(projectRoot, id);
  const workspace = path.join(folder, "workspace");
  const data = path.join(folder, "canvas");
  if (
    ![folder, workspace, data].every((p) =>
      fs.lstatSync(p, { throwIfNoEntry: false })?.isDirectory(),
    )
  )
    return;
  if (
    !fs
      .lstatSync(path.join(data, "project.json"), { throwIfNoEntry: false })
      ?.isFile()
  )
    return;
  return { workspace, data };
}
