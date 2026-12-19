import { Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

function vector(element, key, fallback = "0 0 0") {
  const values = (element?.getAttribute(key) ?? fallback)
    .trim()
    .split(/\s+/)
    .map(Number);
  if (values.length !== 3 || !values.every(Number.isFinite))
    throw Error(`Invalid ${key}.`);
  return new Vector3(...values);
}

function place(node, element) {
  const origin = element.querySelector(":scope > origin");
  node.position.copy(vector(origin, "xyz"));
  const { x, y, z } = vector(origin, "rpy");
  node.rotation.set(x, y, z, "ZYX");
}

// Resolve only explicitly selected files. Never fetch URIs from an assembly.
export async function importAssembly(files) {
  const sources = files.filter((f) => /\.urdf$/i.test(f.name));
  if (sources.length !== 1 || files.some((f) => !/\.(urdf|stl)$/i.test(f.name)))
    throw Error("Select one GLB, or one URDF together with its STL files.");
  const [source] = sources;
  const text = await source.text();
  if (/<!DOCTYPE/i.test(text)) throw Error("Unsupported URDF document type.");
  const robot = new DOMParser().parseFromString(
    text,
    "application/xml",
  ).documentElement;
  if (robot.tagName !== "robot") throw Error("Expected a URDF robot.");
  const root = new Group();
  root.rotation.x = -Math.PI / 2;
  const links = new Map(),
    geometry = new Map();
  const material = new MeshStandardMaterial();
  for (const link of robot.querySelectorAll(":scope > link")) {
    const name = link.getAttribute("name");
    if (!name || links.has(name)) throw Error("Use unique link names.");
    const node = new Group();
    node.name = name;
    root.add(node);
    links.set(name, node);
    for (const visual of link.querySelectorAll(":scope > visual")) {
      const mesh = visual.querySelector("geometry > mesh");
      const filename = mesh?.getAttribute("filename")?.split("/").pop();
      if (!filename || !/\.stl$/i.test(filename))
        throw Error("Only STL visuals are supported.");
      if (!geometry.has(filename)) {
        const matches = files.filter((f) => f.name === filename);
        if (matches.length !== 1)
          throw Error(`Select the URDF with exactly one ${filename}.`);
        geometry.set(
          filename,
          new STLLoader().parse(await matches[0].arrayBuffer()),
        );
      }
      const part = new Mesh(geometry.get(filename), material);
      part.name = `${name}_${node.children.length}`;
      place(part, visual);
      part.scale.copy(vector(mesh, "scale", "1 1 1"));
      node.add(part);
    }
  }
  if (!geometry.size) throw Error("No STL visuals in this URDF.");
  for (const joint of robot.querySelectorAll(":scope > joint")) {
    const name = joint.getAttribute("name");
    const type = joint.getAttribute("type");
    const lookup = (tag) =>
      links.get(joint.querySelector(tag)?.getAttribute("link"));
    const parent = lookup("parent"),
      child = lookup("child");
    if (!parent || child?.parent !== root || joint.querySelector("mimic"))
      throw Error(
        "Use independent joints in a tree, or export a GLB animation.",
      );
    for (let n = parent; n; n = n.parent)
      if (n === child) throw Error("Cyclic joint graph.");
    const frame = new Group();
    place(frame, joint);
    parent.add(frame);
    frame.add(child);
    if (type === "fixed") continue;
    if (!["continuous", "revolute", "prismatic"].includes(type))
      throw Error(`Unsupported joint: ${type}`);
    const slider = type === "prismatic";
    const factor = slider ? 1000 : 180 / Math.PI;
    const limit = joint.querySelector("limit");
    const [min, max] =
      type === "continuous"
        ? [0, 360]
        : ["lower", "upper"].map(
            (k) => Number(limit?.getAttribute(k) || NaN) * factor,
          );
    const axis = vector(joint.querySelector("axis"), "xyz", "1 0 0");
    if (
      !axis.length() ||
      ![min, max].every(Number.isFinite) ||
      min > 0 ||
      max < 0 ||
      min >= max
    )
      throw Error(`Check axis and limits for ${name}. Zero must be in range.`);
    child.userData.inkSpaceJoint = {
      name,
      type: slider ? "slider" : "hinge",
      axis: axis.toArray(),
      min,
      max,
    };
  }
  const data = await new GLTFExporter().parseAsync(root, { binary: true });
  return new File([data], source.name.replace(/\.urdf$/i, ".glb"), {
    type: "model/gltf-binary",
  });
}
