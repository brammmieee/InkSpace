import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { acceleratedRaycast, computeBoundsTree } from "three-mesh-bvh";
import { scene } from "../../config/scene.js";
import { api, projectBase } from "../api.js";
import { assemblyMotions } from "./motion.js";
export async function loadModel(revision) {
  const [gltf, metadata] = await Promise.all([
    new GLTFLoader().loadAsync(`${projectBase}/api/model/${revision}`),
    api(`parts/${revision}`),
  ]);
  const meshes = [],
    hidden = new Set();
  const used = new Set();
  gltf.scene.traverse((m) => {
    if (!m.isMesh) return;
    let id = m.name || `mesh_${meshes.length}`;
    while (used.has(id)) id += "_";
    used.add(id);
    const p = metadata[id];
    m.userData.info = {
      id,
      name: p?.name || id,
      group: p?.group?.[0]?.replace(/:\d+$/, "") || m.parent.name || "Assembly",
      layer: p?.layer || "Unassigned",
    };
    if (p?.hidden === true) hidden.add(id);
    if (m.material.transparent) m.material.depthWrite = false;
    m.geometry.computeBoundingBox();
    m.geometry.computeBoundingSphere();
    if (m.geometry.index?.count > scene.accelerationIndexThreshold) {
      computeBoundsTree.call(m.geometry);
      m.raycast = acceleratedRaycast;
    }
    meshes.push(m);
  });
  if (!meshes.length) throw Error("No mesh bodies in this model");
  const byId = new Map(meshes.map((m) => [m.userData.info.id, m]));
  return {
    model: gltf.scene,
    meshes,
    hidden,
    byId,
    motions: assemblyMotions(gltf.scene, gltf.animations),
  };
}
