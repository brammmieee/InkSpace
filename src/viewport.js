import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { distance, snap, reshape } from "./strokes.js";

import { bindInput, isEraser } from "./scene/input.js";
import { DrawingPlane } from "./scene/DrawingPlane.js";
import { drawOverlay, paintInk, capture, eraseTo } from "./scene/ink.js";
import { vec, dispose } from "./scene/geometry.js";
import { loadModel } from "./scene/model.js";
import { brush, input, pencils } from "../config/drawing.js";
import { camera, scene, plane } from "../config/scene.js";
const halfFovTan = Math.tan(T.MathUtils.degToRad(camera.fovDegrees) / 2);
export class Viewport {
  constructor(canvas, overlay, update, commit) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.update = update;
    this.commit = commit;
    this.scene = new T.Scene();
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    this.renderer.setPixelRatio(
      Math.min(scene.pixelRatioCap, devicePixelRatio),
    );
    this.perspective = new T.PerspectiveCamera(
      camera.fovDegrees,
      1,
      camera.initialNear,
      camera.initialFar,
    );
    this.ortho = new T.OrthographicCamera(
      -1,
      1,
      1,
      -1,
      camera.initialNear,
      camera.initialFar,
    );
    this.camera = this.perspective;
    this.camera.position.set(...camera.initialDirection);
    const controls = (this.controls = new OrbitControls(this.camera, canvas));
    controls.mouseButtons = { LEFT: null, MIDDLE: T.MOUSE.ROTATE, RIGHT: null };
    controls.minDistance = camera.minOrbitDistance;
    controls.addEventListener("change", () => this.draw());
    this.meshes = [];
    this.visible = [];
    this.strokes = [];
    this.annotations = [];
    this.hiddenNotes = new Set();
    this.proposals = [];
    this.hidden = new Set();
    this.selected = new Set();
    this.showAgent = true;
    Object.assign(this, brush);
    this.ray = new T.Raycaster();
    this.ray.firstHitOnly = true;
    this.ink = new T.Group();
    this.scene.add(this.ink, new T.HemisphereLight(...scene.hemisphere));
    for (const { position, intensity } of scene.lights) {
      const light = new T.DirectionalLight(0xffffff, intensity);
      light.position.set(...position);
      this.scene.add(light);
    }
    this.drawingPlane = new DrawingPlane(this);
    this.events = bindInput(this);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }
  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.pending);
    this.events.abort();
    this.observer.disconnect();
    this.controls.dispose();
    this.scene.traverse(dispose);
    this.renderer.dispose();
  }
  async load(revision, view, blank = false) {
    const loaded = blank
      ? { model: new T.Group(), meshes: [], byId: new Map(), hidden: new Set() }
      : await loadModel(revision);
    if (this.dead) {
      loaded.model.traverse(dispose);
      return;
    }
    Object.assign(this, loaded);
    this.scene.add(this.model);
    this.scene.updateMatrixWorld(true);
    this.size =
      new T.Box3()
        .setFromObject(this.model)
        .getSize(new T.Vector3())
        .length() || 1;
    this.controls.maxDistance = this.size * camera.maxOrbitRatio;
    for (const c of [this.perspective, this.ortho]) {
      c.near = this.size * camera.nearRatio;
      c.far = this.size * camera.farRatio;
      c.updateProjectionMatrix();
    }
    this.applyVisibility(this.visibility());
    if (blank) {
      this.reset();
      this.setTool("plane");
      this.drawingPlane.planePreset("XZ");
      this.update({
        hint: "Draw in 3D · Enter to annotate · Space + drag to orbit",
      });
    }
    if (view) this.restore(view, false);
    else this.reset();
    this.update({
      items: this.meshes.map((m) => m.userData.info),
      ready: true,
    });
  }
  resize() {
    this.w = Math.max(1, this.canvas.clientWidth);
    this.h = Math.max(1, this.canvas.clientHeight);
    this.renderer.setSize(this.w, this.h, false);
    this.overlay.width = this.w;
    this.overlay.height = this.h;
    this.perspective.aspect = this.w / this.h;
    this.ortho.left = -this.w / this.h;
    this.ortho.right = this.w / this.h;
    this.ortho.updateProjectionMatrix();
    this.perspective.updateProjectionMatrix();
    this.draw();
  }
  view() {
    return {
      eye: this.camera.position.toArray(),
      target: this.controls.target.toArray(),
      ortho: this.camera === this.ortho,
      zoom: this.camera.zoom,
      aspect: this.w / this.h,
      hidden: [...this.hidden],
    };
  }
  restore(view, visibility = true) {
    this.camera = this.controls.object = view.ortho
      ? this.ortho
      : this.perspective;
    this.camera.position.fromArray(view.eye);
    this.camera.zoom = view.zoom;
    this.camera.updateProjectionMatrix();
    this.controls.target.fromArray(view.target);
    if (visibility) this.applyVisibility({ hidden: new Set(view.hidden) });
    this.sync();
  }
  sync() {
    this.controls.update();
    this.draw();
    this.update({ ortho: this.camera === this.ortho });
  }
  project(orthographic) {
    const view = this.view();
    if (view.ortho === orthographic) return;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const zoom = orthographic ? 1 / (halfFovTan * offset.length()) : 1;
    const eye = offset
      .setLength(
        orthographic
          ? this.size * camera.orthoDistanceRatio
          : 1 / (halfFovTan * view.zoom),
      )
      .add(this.controls.target);
    this.restore(
      { ...view, eye: eye.toArray(), zoom, ortho: orthographic },
      false,
    );
  }
  axis(name, reverse = false) {
    this.project(true);
    this.camera.position
      .copy(this.controls.target)
      .addScaledVector(
        vec(camera.axes[name]),
        this.size * camera.orthoDistanceRatio * (reverse ? -1 : 1),
      );
    this.sync();
  }
  frame(
    objects = this.visible,
    dir = this.camera.position.clone().sub(this.controls.target),
  ) {
    if (!objects.length) return;
    const box = new T.Box3();
    for (const m of objects) box.expandByObject(m);
    box.getCenter(this.controls.target);
    const s = box.getSize(new T.Vector3());
    const d =
      Math.max(
        s.y,
        Math.hypot(s.x, s.z),
        Math.hypot(s.x, s.z) / this.perspective.aspect,
      ) * camera.frameDistanceRatio;
    if (this.camera === this.ortho) {
      this.ortho.zoom = 1 / (halfFovTan * d);
      this.ortho.updateProjectionMatrix();
    }
    this.camera.position
      .copy(this.controls.target)
      .addScaledVector(
        dir.normalize(),
        this.camera === this.ortho ? this.size * camera.orthoDistanceRatio : d,
      );
    this.sync();
  }
  reset() {
    this.project(false);
    if (!this.meshes.length) {
      this.controls.target.set(0, 0, 0);
      this.camera.position.set(0, 0, camera.blankHeight / (2 * halfFovTan));
      this.sync();
      return;
    }
    this.frame(this.visible, vec(camera.initialDirection));
  }
  visibility() {
    return { hidden: this.hidden, selected: this.selected };
  }
  setHidden(ids) {
    const hidden = new Set(ids);
    if (
      hidden.size === this.hidden.size &&
      [...hidden].every((id) => this.hidden.has(id))
    )
      return;
    this.recordVisibility(this.visibility());
    this.applyVisibility({ hidden });
  }
  applyVisibility({ hidden, selected = this.selected }) {
    this.hidden = hidden;
    this.visible = this.meshes.filter(
      (m) => (m.visible = !this.hidden.has(m.userData.info.id)),
    );
    this.selected = new Set([...selected].filter((id) => !this.hidden.has(id)));
    this.update({ hidden: this.hidden, selected: this.selected });
    this.highlight();
    this.paint();
  }
  select(id, additive = false) {
    const next = additive ? new Set(this.selected) : new Set();
    if (id) {
      if (next.has(id)) next.delete(id);
      else next.add(id);
    }
    this.selected = next;
    this.update({ selected: next });
    this.highlight();
  }
  hideSelection(isolate = false) {
    if (!this.selected.size) return;
    this.setHidden(
      isolate
        ? [...this.byId.keys()].filter((id) => !this.selected.has(id))
        : [...this.hidden, ...this.selected],
    );
  }
  highlight() {
    const agent = new Set(
      this.showAgent ? this.proposals.flatMap((p) => p.parts) : [],
    );
    for (const m of this.meshes) {
      if (m.original) {
        m.material.dispose();
        m.material = m.original;
        m.original = null;
      }
      const id = m.userData.info.id;
      if (!this.previewing && (this.selected.has(id) || agent.has(id))) {
        m.original = m.material;
        m.material = m.material.clone();
        const c = m.material.emissive || m.material.color;
        c?.setHex(this.selected.has(id) ? scene.selected : scene.suggested);
      }
    }
    this.draw();
  }
  screen(point) {
    const p = vec(point).project(this.camera);
    return [((1 + p.x) * this.w) / 2, ((1 - p.y) * this.h) / 2];
  }
  matches(view) {
    return (
      view.ortho === (this.camera === this.ortho) &&
      Math.abs(this.camera.zoom - view.zoom) < camera.matchTolerance &&
      vec(view.eye).distanceTo(this.camera.position) <
        this.size * camera.matchTolerance &&
      vec(view.target).distanceTo(this.controls.target) <
        this.size * camera.matchTolerance
    );
  }
  draw() {
    if (this.dead || this.pending) return;
    this.pending = requestAnimationFrame(() => {
      this.pending = null;
      this.render();
    });
  }
  render() {
    if (!this.w) return;
    if (this.camera === this.perspective && this.size) {
      this.camera.near = Math.max(
        this.size * camera.minNearRatio,
        this.camera.position.distanceTo(this.controls.target) *
          camera.orbitNearRatio,
      );
      this.camera.updateProjectionMatrix();
    }
    if (this.comparison) {
      // Scissor both passes in the same viewport so the camera stays aligned.
      const x = Math.round(this.w * this.split);
      const renderer = this.renderer;
      renderer.setScissorTest(true);
      try {
        this.model.visible = false;
        this.comparison.visible = true;
        renderer.setScissor(0, 0, x, this.h);
        renderer.render(this.scene, this.camera);
        this.model.visible = true;
        this.comparison.visible = false;
        renderer.setScissor(x, 0, this.w - x, this.h);
        renderer.render(this.scene, this.camera);
      } finally {
        renderer.setScissorTest(false);
        this.model.visible = true;
        this.comparison.visible = false;
      }
    } else this.renderer.render(this.scene, this.camera);
    drawOverlay(this);
  }
  snapshot() {
    return capture(this);
  }
  paint() {
    paintInk(this);
  }
  coords(e) {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  aim([x, y]) {
    this.ray.setFromCamera(
      { x: (x / this.w) * 2 - 1, y: 1 - (y / this.h) * 2 },
      this.camera,
    );
    return this.ray.ray;
  }
  hit(xy) {
    this.aim(xy);
    return this.ray.intersectObjects(this.visible, false)[0];
  }
  planeAt(point) {
    return new T.Plane().setFromNormalAndCoplanarPoint(
      this.camera.getWorldDirection(new T.Vector3()),
      point,
    );
  }
  setTool(tool) {
    this.cancel();
    // Erasing preserves the current drawing context, including a hidden grid.
    if (tool !== "erase") this.planeActive = tool === "plane";
    this.tool = tool;
    if (pencils.includes(tool)) this.pencil = tool;
    if (this.drawingPlane.grid)
      this.drawingPlane.grid.visible = !!this.planeActive;
    this.update({ tool, planeActive: this.planeActive });
    this.draw();
  }
  resetDepth() {
    if (this.tool !== "plane" || this.drag || !this.model) return;
    this.drawingPlane.setPlane(null);
    this.update({ hint: "Tap to set depth · drag to draw" });
  }
  cancel() {
    this.drag = null;
    this.measure = null;
    this.paint();
  }
  recallStroke(stroke) {
    this.restore(stroke.view);
    if (stroke.mode === "plane") {
      this.setTool("plane");
      this.drawingPlane.recall(stroke);
    }
    this.choose(stroke.id);
  }
  choose(id) {
    this.focus = id;
    this.update({ focus: id });
    this.draw();
  }
  start(e) {
    if (this.drag?.keyboard) {
      this.finish(e);
      return;
    }
    const xy = this.coords(e),
      mode = isEraser(e) ? "erase" : this.quick ? this.pencil : this.tool;
    if (mode === "erase") {
      this.drag = { erased: new Set(), last: xy };
      return eraseTo(this, xy);
    }
    if (mode === "select") {
      this.select(this.hit(xy)?.object.userData.info.id, e.shiftKey);
      return;
    }
    if (mode === "edit") {
      this.beginEdit(xy);
      return;
    }
    const hit = this.hit(xy);
    if (mode === "plane" && (this.drawingPlane.placing || e.altKey))
      return this.drawingPlane.place(
        hit,
        this.drawingPlane.placing === "Face" || e.altKey,
      );
    const settingDepth = mode === "plane" && !this.drawingPlane.plane;
    if (mode === "plane" && (e.shiftKey || settingDepth)) {
      if (e.shiftKey && this.drawingPlane.plane)
        this.drawingPlane.setPlane(
          hit?.point || this.controls.target,
          this.drawingPlane.plane.normal,
          this.drawingPlane.kind,
        );
      else this.drawingPlane.setPlane(hit?.point || this.controls.target);
      this.update({ hint: "" });
      if (e.shiftKey) return;
    }
    if (
      mode === "plane" &&
      Math.abs(this.aim(xy).direction.dot(this.drawingPlane.plane.normal)) <
        plane.minRayDot
    )
      return this.update({
        hint: "Plane is edge-on. Click Look at plane or orbit.",
      });
    if (mode === "measure" && !hit) return;
    const stroke = {
      annotation: this.addTo,
      id: crypto.randomUUID(),
      mode,
      view: this.view(),
      points: [],
      parts: [],
      names: {},
      breaks: [],
      anchored: [],
      color: this.color,
      width: this.width,
    };
    if (mode === "measure" && this.measure) {
      this.drag = { stroke: this.measure };
      this.measure = null;
    } else this.drag = { stroke, last: xy };
    if (mode === "plane") {
      stroke.plane = this.drawingPlane.snapshot();
      this.drag.raw = [];
      if (settingDepth) this.drag.depthTap = xy;
    }
    this.sample(xy, e.ctrlKey);
    if (mode === "measure" && this.drag) {
      const s = this.drag.stroke;
      if (s.points.length === 1) {
        this.measure = s;
        this.drag = null;
        this.update({ hint: "Pick the second measurement point" });
      } else {
        s.label = distance(s.points);
        this.finish(e);
      }
    }
  }
  sample(xy, ctrl) {
    const d = this.drag,
      s = d.stroke,
      n = s.points.length;
    const hit = this.hit(xy),
      info = hit?.object.userData.info;
    let part = info?.id || null,
      point;
    if (info) s.names[part] = info.name;
    if (s.mode === "view") point = [xy[0] / this.w, xy[1] / this.h, 0];
    else if (s.mode === "plane") {
      const p = this.aim(xy).intersectPlane(
        this.drawingPlane.plane,
        new T.Vector3(),
      );
      if (
        !p ||
        p.distanceTo(this.camera.position) > this.size * plane.maxDistanceRatio
      )
        return;
      if (!hit || p.distanceTo(hit.point) > this.size * plane.anchorTolerance)
        part = null;
      if (!n && part) s.anchored = [0];
      d.raw.push(p.toArray());
      s.parts.push(part);
      d.hit = hit;
      d.lastPart = part;
      this.preview(ctrl);
      return;
    } else {
      if (!hit) {
        d.gap = true;
        return;
      }
      if (
        s.mode === "surface" &&
        n &&
        (d.gap ||
          part !== s.parts.at(-1) ||
          Math.abs(hit.distance - d.depth) >
            (input.depthBreakPx *
              (this.camera === this.ortho
                ? 1 / this.ortho.zoom
                : halfFovTan * hit.distance)) /
              this.h)
      )
        s.breaks.push(n);
      d.gap = false;
      if (s.mode === "surface" && hit.face) {
        const normal = hit.face.normal
          .clone()
          .applyNormalMatrix(
            new T.Matrix3().getNormalMatrix(hit.object.matrixWorld),
          );
        if (normal.dot(this.ray.ray.direction) > 0) normal.negate();
        (d.normals ??= []).push(normal);
      }
      d.depth = hit.distance;
      point = hit.point.toArray();
    }
    s.points.push(point);
    s.parts.push(part);
  }
  preview(ctrl) {
    const d = this.drag,
      s = d.stroke;
    d.snap = ctrl && d.hit && d.raw.length > 1 ? d.hit.point.toArray() : null;
    s.points = d.snap ? snap(d.raw, d.snap) : d.raw;
    s.parts[s.parts.length - 1] = d.snap
      ? d.hit.object.userData.info.id
      : d.lastPart;
    s.anchored = s.parts[0] ? [0] : [];
    if (d.snap) s.anchored.push(s.points.length - 1);
  }
  move(e) {
    const xy = (this.cursor = this.coords(e)),
      d = this.drag;
    if (!d) return;
    if (d.erased) return eraseTo(this, xy);
    if (d.edit) {
      const p = this.aim(xy).intersectPlane(d.plane, new T.Vector3());
      if (!p) return;
      d.stroke.points = reshape(
        d.edit,
        d.index,
        p.sub(d.origin),
        d.rotate ? (xy[0] - d.last[0]) * input.radiansPerPixel : 0,
        d.plane.normal,
      );
      d.stroke.parts = d.edit.parts.map((id, i) =>
        d.edit.anchored.includes(i) ? id : null,
      );
    } else {
      const [x, y] = d.last,
        dx = xy[0] - x,
        dy = xy[1] - y;
      if (d.depthTap) {
        if (Math.hypot(dx, dy) <= input.tapSlopPx) return;
        d.depthTap = null;
      }
      const steps = Math.ceil(Math.hypot(dx, dy) / input.sampleStepPx);
      for (let i = 1; i <= steps; i++)
        this.sample([x + (dx * i) / steps, y + (dy * i) / steps], e.ctrlKey);
      d.last = xy;
    }
    this.paint();
  }
  finish(e) {
    const d = this.drag;
    if (!d) return;
    if (d.depthTap) return this.cancel();
    if (d.erased) {
      this.drag = null;
      if (!d.erased.size) return;
      if (d.erased.has(this.focus)) this.choose(null);
      this.commit(this.strokes.filter((s) => !d.erased.has(s.id)));
      return;
    }
    if (d.raw) this.preview(e.ctrlKey);
    const s = d.stroke;
    if (!s.points.length) return this.cancel();
    // Keep an edit's screenshot independent of the original for undo/redo.
    if (d.edit) s.id = crypto.randomUUID();
    s.view = this.view();
    const next = d.edit
      ? this.strokes.map((x) => (x.id === d.edit.id ? s : x))
      : [...this.strokes, s];
    this.drag = null;
    this.choose(s.id);
    // History records the previous strokes before painting and capturing this edit.
    this.commit(next, s.id, this.annotations, d.normals);
  }
  beginEdit(xy, keyboard = false, rotate = false) {
    let best = keyboard ? Infinity : input.editRadiusPx,
      match;
    for (const s of this.shown.filter(
      (s) => s.mode === "plane" && (!keyboard || s.id === this.focus),
    )) {
      s.points.forEach((p, index) => {
        const q = this.screen(p),
          dist = Math.hypot(q[0] - xy[0], q[1] - xy[1]);
        if (dist < best) {
          best = dist;
          match = { s, index };
        }
      });
    }
    if (!match)
      return this.update({ hint: "Select a 3D plane stroke to reshape" });
    const { index } = match,
      s = this.strokes.find((mark) => mark.id === match.s.id),
      plane = this.planeAt(vec(s.points[index]));
    this.choose(s.id);
    this.drag = {
      edit: s,
      stroke: structuredClone(s),
      keyboard,
      rotate,
      index,
      plane,
      origin: this.aim(xy).intersectPlane(plane, new T.Vector3()),
      last: xy,
    };
  }
}
