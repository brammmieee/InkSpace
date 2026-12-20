import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { server } from "./config/server.js";
import { limits } from "./config/drawing.js";
import { validateGlb } from "./server/glb.js";

export const xyz = z.tuple([z.number(), z.number(), z.number()]);
export function openStore(directory, projectName) {
  const dir = path.resolve(directory);
  fs.mkdirSync(dir, { recursive: true });
  const file = (name) => path.join(dir, name);
  const read = (name) => JSON.parse(fs.readFileSync(file(name), "utf8"));
  function write(name, data) {
    const tmp = file(`.${randomUUID()}.tmp`);
    fs.writeFileSync(tmp, data, { mode: 0o600 });
    fs.renameSync(tmp, file(name));
  }
  const json = (name, data) => write(name, JSON.stringify(data));
  const state = () =>
    fs.existsSync(file("project.json"))
      ? read("project.json")
      : {
          project: projectName,
          active: null,
          revisions: [],
          sketches: [],
        };
  function get(id) {
    const meta = state().sketches.find((s) => s.id === id);
    if (!meta) throw Error("Unknown sketch");
    return { ...meta, ...read(`${id}.json`) };
  }
  function revision(id) {
    const rev = state().revisions.find((r) => r.id === id);
    if (!rev) throw Error("Unknown revision");
    return rev;
  }
  const glb = (id) => file(`${revision(id).id}.glb`);
  const parts = (id) => read(`${revision(id).id}.parts.json`);
  function addSketch(data, revision, name, activateNew = true) {
    const id = randomUUID();
    data.sketches.push({
      id,
      revision,
      name: name || `Sketch ${data.sketches.length + 1}`,
    });
    json(`${id}.json`, {
      version: 0,
      strokes: [],
      annotations: [],
      proposals: [],
    });
    if (activateNew || !data.active) data.active = id;
    json("project.json", data);
    return id;
  }
  function create(rev, name) {
    revision(rev);
    return addSketch(state(), rev, name);
  }
  function blank() {
    const data = state();
    const id = randomUUID();
    data.revisions.push({
      id,
      name: "Blank canvas",
      blank: true,
      created: new Date().toISOString(),
    });
    return addSketch(data, id, "Concept");
  }
  function addRevision(name, bytes, metadata = {}) {
    validateGlb(bytes);
    const data = state(),
      id = randomUUID();
    write(`${id}.glb`, bytes);
    json(`${id}.parts.json`, metadata);
    data.revisions.push({ id, name, created: new Date().toISOString() });
    // Browsing an imported revision must not redirect an active MCP review.
    return addSketch(data, id, undefined, false);
  }
  function activate(id) {
    get(id);
    json("project.json", { ...state(), active: id });
  }
  const camera = z.object({
    eye: xyz,
    target: xyz,
    ortho: z.boolean(),
    zoom: z.number().positive(),
    aspect: z.number().positive(),
    hidden: z.array(z.string()),
  });
  const stroke = z.object({
    annotation: z.uuid().optional(),
    id: z.uuid(),
    mode: z.enum(["surface", "plane", "view", "measure"]),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    width: z.number().min(limits.minWidth).max(limits.maxWidth),
    view: camera,
    plane: z
      .object({
        anchor: xyz,
        normal: xyz.refine((values) => Math.hypot(...values) > 0),
        kind: z.enum([
          "View",
          "Face",
          "3 points",
          "XY",
          "XZ",
          "YZ",
          "Estimated",
        ]),
        offsetMm: z.number(),
      })
      .optional(),
    points: z.array(xyz).min(1),
    parts: z.array(z.string().nullable()),
    breaks: z.array(z.number().int().nonnegative()),
    label: z.string().max(limits.labelLength).optional(),
    anchored: z.array(z.number().int()).optional(),
    names: z.record(z.string(), z.string()).optional(),
  });
  const annotation = z.object({
    id: z.uuid(),
    number: z.number().int().positive(),
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
    text: z.string().trim().min(1).max(limits.labelLength),
    status: z.enum(["open", "resolved"]),
  });
  const schema = z.object({
    annotations: z.array(annotation).optional(),
    version: z.number().int(),
    strokes: z.array(stroke),
    image: z.string().optional(),
    detailImage: z.string().optional(),
    imageId: z.uuid().optional(),
  });
  function save(id, input) {
    const current = get(id),
      { version, strokes, image, detailImage, imageId, annotations } =
        schema.parse(input);
    if (current.version !== version)
      throw Error("Sketch changed in another tab. Reload before editing.");
    if (current.annotations?.length && !annotations)
      throw Error("Reload InkSpace to edit this annotated sketch.");
    const notes = annotations ?? [];
    const ids = new Set(notes.map((note) => note.id));
    if (
      ids.size !== notes.length ||
      new Set(notes.map((note) => note.number)).size !== notes.length ||
      strokes.some((mark) => mark.annotation && !ids.has(mark.annotation))
    )
      throw Error("Invalid annotation reference");
    if (image && imageId && strokes.some((s) => s.id === imageId)) {
      const images = [["", image]];
      if (
        detailImage &&
        strokes.some((s) => s.id === imageId && s.mode === "surface")
      )
        images.push(["-detail", detailImage]);
      for (const [suffix, data] of images) {
        if (!data.startsWith("data:image/jpeg;base64,"))
          throw Error("Bad view image");
        write(
          `${id}-${imageId}${suffix}.jpg`,
          Buffer.from(data.split(",")[1], "base64"),
        );
      }
    }
    json(`${id}.json`, {
      version: version + 1,
      annotations: notes,
      strokes,
      proposals: current.proposals,
    });
    activate(id);
    return version + 1;
  }
  function detailPath(id, stroke) {
    if (stroke.mode !== "surface") return;
    const name = file(`${id}-${stroke.id}-detail.jpg`);
    if (fs.existsSync(name)) return name;
  }
  function photo(id, strokeId) {
    if (!get(id).strokes.some((s) => s.id === strokeId))
      throw Error("Unknown stroke");
    return fs.readFileSync(file(`${id}-${strokeId}.jpg`)).toString("base64");
  }
  function proposals(id, fn) {
    const s = get(id);
    json(`${id}.json`, { ...s, proposals: fn(s.proposals) });
  }
  return {
    dir,
    catalog: state,
    get,
    revision,
    glb,
    parts,
    create,
    blank,
    addRevision,
    activate,
    save,
    detailPath,
    photo,
    proposals,
    xyz,
  };
}
export const {
  dir,
  catalog,
  get,
  revision,
  glb,
  parts,
  create,
  blank,
  addRevision,
  activate,
  save,
  detailPath,
  photo,
  proposals,
} = openStore(server.directory, server.projectName);
