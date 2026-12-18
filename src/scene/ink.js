import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { vec, dispose } from "./geometry.js";
import { ink, snapshot } from "../../config/scene.js";
import { input, annotationStyle } from "../../config/drawing.js";
// View marks scale with viewport height, preserving the original drawing aspect.
function viewPoint({ w, h }, stroke, x, y) {
  return [(x - 0.5) * stroke.view.aspect * h + w / 2, y * h];
}
// Use the very same bounds for painting and erasing a dimension.
function labelBounds(viewport, stroke, ctx) {
  const { left, right, above, below, font } = ink.label;
  const [a, b] = stroke.points;
  const [x, y] = viewport.screen(vec(a).lerp(vec(b), 0.5).toArray());
  ctx.font = font;
  return {
    x,
    y,
    left: x - left,
    top: y - above,
    width: ctx.measureText(stroke.label).width + left + right,
    height: above + below,
  };
}
export function drawOverlay(viewport) {
  const ctx = viewport.overlay.getContext("2d");
  ctx.clearRect(0, 0, viewport.w, viewport.h);
  if (viewport.tool === "plane")
    for (const point of viewport.drawingPlane.picks || []) {
      ctx.fillStyle = ink.pick.color;
      ctx.beginPath();
      ctx.arc(
        ...viewport.screen(point.toArray()),
        ink.pick.radius,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  for (const s of viewport.shown || []) {
    if (s.mode === "view" && viewport.matches(s.view)) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (const [x, y] of s.points)
        ctx.lineTo(...viewPoint(viewport, s, x, y));
      ctx.stroke();
    }
    if (s.mode === "measure" && s.points.length > 1) {
      const { x, y, left, top, width, height } = labelBounds(viewport, s, ctx);
      ctx.fillStyle = ink.label.background;
      ctx.fillRect(left, top, width, height);
      ctx.fillStyle = s.color;
      ctx.fillText(s.label, x, y);
    }
    if (
      viewport.tool === "edit" &&
      s.id === viewport.focus &&
      s.mode === "plane"
    ) {
      for (
        let i = 0;
        i < s.points.length;
        i += Math.ceil(s.points.length / ink.edit.maxHandles)
      ) {
        ctx.beginPath();
        ctx.arc(
          ...viewport.screen(s.points[i]),
          ink.edit.radius,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = ink.edit.color;
        ctx.fill();
      }
    }
  }
  if (viewport.markers) {
    ctx.save();
    ctx.font = annotationStyle.markerFont;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const note of viewport.annotations) {
      const mark = viewport.shown.find(
        (s) =>
          s.annotation === note.id &&
          s.mode &&
          (s.mode !== "view" || viewport.matches(s.view)) &&
          (s.mode !== "surface" || !viewport.hidden.has(s.parts[0])),
      );
      if (!mark?.points.length) continue;
      const point = mark.points[0];
      const [x, y] =
        mark.mode === "view"
          ? viewPoint(viewport, mark, ...point)
          : viewport.screen(point);
      ctx.beginPath();
      ctx.arc(x, y, annotationStyle.markerRadius, 0, Math.PI * 2);
      ctx.fillStyle = note.color;
      ctx.fill();
      ctx.fillStyle = annotationStyle.markerText;
      ctx.fillText(note.number, x, y);
    }
    ctx.restore();
  }
  if (viewport.drag?.snap) {
    ctx.strokeStyle = ink.snap.color;
    ctx.lineWidth = ink.snap.width;
    ctx.beginPath();
    ctx.arc(
      ...viewport.screen(viewport.drag.snap),
      ink.snap.radius,
      0,
      2 * Math.PI,
    );
    ctx.stroke();
  }
}
export function capture(viewport) {
  viewport.render();
  const image = document.createElement("canvas"),
    scale = Math.min(1, snapshot.maxWidth / viewport.w);
  image.width = viewport.w * scale;
  image.height = viewport.h * scale;
  const c = image.getContext("2d");
  c.fillStyle = snapshot.background;
  c.fillRect(0, 0, image.width, image.height);
  for (const layer of [viewport.canvas, viewport.overlay])
    c.drawImage(layer, 0, 0, image.width, image.height);
  return image.toDataURL("image/jpeg", snapshot.quality);
}
export function paintInk(viewport) {
  viewport.ink.children.forEach(dispose);
  viewport.ink.clear();
  const draft = viewport.drag?.stroke;
  const hidden = new Set(viewport.hiddenNotes);
  for (const note of viewport.annotations)
    if (note.status === "resolved") hidden.add(note.id);
  viewport.shown = viewport.strokes
    .filter(
      (s) =>
        !hidden.has(s.annotation) &&
        s.id !== draft?.id &&
        !viewport.drag?.erased?.has(s.id),
    )
    .map((s) =>
      s.annotation && s.annotation === viewport.selectedNote
        ? { ...s, width: s.width + annotationStyle.highlightWidth }
        : s,
    );
  if (draft) viewport.shown.push(draft);
  if (viewport.showAgent)
    for (const p of viewport.proposals)
      viewport.shown.push({
        ...p,
        ...ink.proposal,
        breaks: [],
        parts: [],
      });
  for (const s of viewport.shown) {
    if (s.mode === "view" || !s.points.length) continue;
    const ends = [0, ...s.breaks, s.points.length];
    for (let j = 1; j < ends.length; j++) {
      if (s.mode === "surface" && viewport.hidden.has(s.parts[ends[j - 1]]))
        continue;
      const pts = s.points.slice(ends[j - 1], ends[j]).flat();
      if (pts.length < 3) continue;
      if (pts.length === 3) pts.push(pts[0] + ink.dotLength, pts[1], pts[2]);
      const mat = new LineMaterial({
        color: s.color,
        linewidth: s.width,
        polygonOffset: true,
        polygonOffsetFactor: ink.polygonOffsetFactor,
        polygonOffsetUnits: ink.polygonOffsetUnits,
        depthWrite: false,
        transparent: true,
        depthTest: s.mode !== "measure",
      });
      const line = new Line2(new LineGeometry().setPositions(pts), mat);
      if (s.mode) line.userData.stroke = s;
      line.renderOrder = ink.renderOrder;
      viewport.ink.add(line);
    }
  }
  viewport.draw();
}
function eraseAt(viewport, xy) {
  const [x, y] = xy,
    erased = viewport.drag.erased;
  // View strokes and measurement labels live on the 2D overlay.
  for (const s of viewport.shown) {
    if (erased.has(s.id)) continue;
    if (s.mode === "view" && viewport.matches(s.view)) {
      if (
        s.points.some(([u, v]) => {
          const [sx, sy] = viewPoint(viewport, s, u, v);
          return (
            Math.hypot(sx - x, sy - y) <= input.eraseRadiusPx + s.width / 2
          );
        })
      ) {
        erased.add(s.id);
        return;
      }
    } else if (s.mode === "measure") {
      const { left, top, width, height } = labelBounds(
        viewport,
        s,
        viewport.overlay.getContext("2d"),
      );
      if (x >= left && x <= left + width && y >= top && y <= top + height) {
        erased.add(s.id);
        return;
      }
    }
  }
  viewport.aim(xy);
  viewport.ray.params.Line2 = { threshold: 2 * input.eraseRadiusPx };
  for (const hit of viewport.ray.intersectObjects(
    viewport.ink.children,
    false,
  )) {
    const stroke = hit.object.userData.stroke;
    if (!stroke || erased.has(stroke.id)) continue;
    if (stroke.mode !== "measure") {
      // Check visibility at the line itself, not at the cursor's centre.
      const point = hit.pointOnLine;
      const cover = viewport.hit(viewport.screen(point.toArray()));
      if (
        cover &&
        cover.distance + viewport.size * ink.occlusionTolerance <
          point.distanceTo(viewport.ray.ray.origin)
      )
        continue;
    }
    erased.add(stroke.id);
    return;
  }
}
export function eraseTo(viewport, xy) {
  const { last, erased } = viewport.drag;
  const before = erased.size,
    dx = xy[0] - last[0],
    dy = xy[1] - last[1];
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / input.eraseStepPx));
  for (let i = 1; i <= steps; i++)
    eraseAt(viewport, [last[0] + (dx * i) / steps, last[1] + (dy * i) / steps]);
  viewport.drag.last = xy;
  if (erased.size !== before) viewport.paint();
}
