import {
  axisByCode,
  toolByCode,
  codes,
  padSelection,
  padProjection,
} from "../shortcuts.js";
import * as T from "three";
import { input } from "../../config/drawing.js";
// Pointer Events names the inverted pen tip button 5.
export const isEraser = (e) => e.pointerType === "pen" && e.button === 5;
export function bindInput(viewport) {
  const events = new AbortController();
  const { canvas, controls } = viewport;
  const plane = viewport.drawingPlane;
  let releasePending = false,
    slide = null;
  function endSlide(cancel = false) {
    if (!slide) return;
    if (cancel) plane.offsetPlane(slide.start);
    slide = null;
    canvas.style.cursor = "";
    viewport.update({ hint: "" });
  }
  let tap = null,
    drawingPointer = null;
  const on = (el, type, fn, capture = false) =>
    el.addEventListener(type, fn, { capture, signal: events.signal });
  on(
    canvas,
    "pointerdown",
    (e) => {
      document.activeElement?.blur();
      if (viewport.previewing) {
        controls.mouseButtons.LEFT = T.MOUSE.ROTATE;
        return;
      }
      if (e.pointerType === "touch") {
        // Leave navigation to OrbitControls; ignore palm contact during ink.
        if (drawingPointer != null || viewport.drag || slide) {
          e.stopImmediatePropagation();
          return;
        }
        if (!viewport.fingerDraw) {
          if (e.isPrimary && viewport.tool === "select")
            tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
          else tap = null;
          return;
        }
      }
      if (
        releasePending &&
        e.button === 0 &&
        e.isPrimary &&
        viewport.tool === "plane" &&
        plane.plane
      ) {
        releasePending = false;
        e.stopImmediatePropagation();
        canvas.setPointerCapture(e.pointerId);
        slide = {
          pointer: e.pointerId,
          y: e.clientY,
          start: plane.planeOffset,
        };
        canvas.style.cursor = "ns-resize";
        return;
      }
      if (e.button === 1) {
        e.preventDefault();
        controls.mouseButtons.MIDDLE = e.ctrlKey
          ? T.MOUSE.DOLLY
          : T.MOUSE.ROTATE;
      }
      if (
        viewport.spaceHeld &&
        e.button === 0 &&
        e.isPrimary &&
        !viewport.drag
      ) {
        // Let OrbitControls handle the tip just like a middle mouse button.
        controls.mouseButtons.LEFT = e.ctrlKey ? T.MOUSE.DOLLY : T.MOUSE.ROTATE;
        return;
      }
      if ((e.button === 0 || isEraser(e)) && e.isPrimary && viewport.model) {
        e.stopImmediatePropagation();
        canvas.setPointerCapture(e.pointerId);
        drawingPointer = e.pointerId;
        viewport.start(e);
      }
    },
    true,
  );
  on(canvas, "auxclick", (e) => e.preventDefault());
  on(canvas, "pointermove", (e) => {
    if (viewport.previewing) return;
    if (slide) {
      if (e.pointerId !== slide.pointer) return;
      const mm = slide.start + (slide.y - e.clientY) * input.offsetMmPerPixel;
      plane.offsetPlane(mm);
      viewport.update({
        hint: `Offset ${mm.toFixed(input.measurementDecimals)} mm`,
      });
      return;
    }
    if (
      tap &&
      Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > input.tapSlopPx
    )
      tap = null;
    if (drawingPointer != null && drawingPointer !== e.pointerId) return;
    viewport.move(e);
  });
  on(canvas, "pointerup", (e) => {
    if (slide?.pointer === e.pointerId) return endSlide();
    if (tap?.id === e.pointerId) {
      tap = null;
      if (viewport.model && !viewport.drag && viewport.tool === "select")
        viewport.start(e);
    }
    if (drawingPointer === e.pointerId) {
      drawingPointer = null;
      viewport.finish(e);
    }
  });
  on(canvas, "pointercancel", (e) => {
    if (slide?.pointer === e.pointerId) return endSlide(true);
    tap = null;
    if (drawingPointer === e.pointerId) {
      drawingPointer = null;
      viewport.cancel();
    }
  });
  on(window, "keydown", (e) => key(e));
  on(window, "keyup", (e) => {
    if (e.code === codes.release && releasePending) {
      releasePending = false;
      plane.setPlane(null);
      viewport.update({ hint: "" });
    }
    if (e.code === codes.quick) viewport.quick = false;
    if (e.code === "Space") setSpace(false);
    if (e.key === "Control" && viewport.drag?.raw) {
      viewport.preview(false);
      viewport.paint();
    }
  });
  on(window, "blur", () => {
    releasePending = false;
    endSlide(true);
    viewport.quick = false;
    drawingPointer = null;
    tap = null;
    setSpace(false);
    viewport.cancel();
  });
  function setSpace(active) {
    viewport.spaceHeld = active;
    viewport.canvas.style.cursor = active ? "grab" : "";
  }
  function key(e) {
    if (viewport.previewing) return;
    if (slide) {
      if (e.code === "Escape") endSlide(true);
      return;
    }
    if (e.code !== codes.release && releasePending) {
      releasePending = false;
      viewport.update({ hint: "" });
    }
    if (
      (e.altKey && e.code !== codes.hide) ||
      e.metaKey ||
      /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
      !viewport.model
    )
      return;
    const axis = axisByCode[e.code],
      tool = toolByCode[e.code];
    if (e.code === "Space") {
      e.preventDefault();
      setSpace(true);
      return;
    }
    if (e.key === "Control" && viewport.drag?.raw) {
      viewport.preview(true);
      viewport.paint();
      return;
    }
    if (
      e.code === codes.undo ||
      (e.code === codes.redo && !e.ctrlKey) ||
      (e.ctrlKey && e.code === "KeyY") /* conventional Ctrl+Y */
    ) {
      if (viewport.drag || viewport.measure) viewport.cancel();
      else if (e.code !== codes.undo || e.shiftKey) viewport.redo?.();
      else viewport.undo?.();
    } else if (axis && (!e.ctrlKey || e.code.startsWith("Numpad")))
      viewport.axis(axis, e.ctrlKey || e.shiftKey);
    else if (e.ctrlKey) return;
    else if (e.code === codes.hide) {
      if (e.altKey) viewport.setHidden([]);
      else viewport.hideSelection(e.shiftKey);
    } else if (e.code === codes.quick) viewport.quick = true;
    else if (tool && !e.repeat)
      viewport.setTool(
        viewport.tool === tool && ["erase", "edit"].includes(tool)
          ? viewport.pencil
          : tool,
      );
    else if (e.code === codes.planeAlt) viewport.setTool("plane");
    else if (e.code === codes.release && e.shiftKey)
      viewport.drawingPlane.facePlane();
    else if (e.code === codes.release && !e.repeat && !viewport.drag) {
      if (!plane.plane && !plane.placing && viewport.meshes.length) {
        viewport.setTool("plane");
        plane.planePreset("Face");
        viewport.update({ hint: "" });
      } else {
        releasePending = true;
      }
      if (viewport.tool === "plane" && plane.plane)
        viewport.update({
          hint: "Drag up or down to offset · tap to release plane",
        });
    } else if ([codes.grab, codes.rotate].includes(e.code) && !e.repeat) {
      viewport.setTool("edit");
      viewport.beginEdit(
        viewport.cursor || [viewport.w / 2, viewport.h / 2],
        true,
        e.code === codes.rotate,
      );
    } else if (e.code === "Escape") {
      if (viewport.drawingPlane.placing) viewport.drawingPlane.setPlane(null);
      else if (viewport.drag || viewport.measure) viewport.cancel();
      else {
        viewport.select();
        viewport.setTool("select");
      }
    } else if (e.code === "Enter" && viewport.drag?.keyboard)
      viewport.finish(e);
    else if (e.code === "Home" || e.code === codes.frame) viewport.frame();
    else if (e.code === codes.reset) viewport.reset();
    else if (e.code === padSelection && viewport.selected.size)
      viewport.frame([...viewport.selected].map((id) => viewport.byId.get(id)));
    else if (e.code === padProjection || e.code === codes.projection)
      viewport.project(viewport.camera !== viewport.ortho);
    else return;
    e.preventDefault();
  }
  return events;
}
