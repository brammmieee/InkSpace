import React, { useEffect, useRef, useState } from "react";
import { MoveHorizontal } from "lucide-react";
import { input } from "../../config/drawing.js";

export function PlaneOffset({ engine }) {
  const plane = engine.drawingPlane;
  const track = useRef(null);
  const drag = useRef(null);
  const [editing, edit] = useState(false);
  const value = Number(plane.planeOffset.toFixed(2));
  const move = (mm) => {
    if (!engine.drag) plane.offsetPlane(Math.round(mm * 100) / 100);
  };
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const wheel = (event) => {
      event.preventDefault();
      const delta = event.deltaY || -event.deltaX;
      const steps = event.deltaMode ? Math.sign(delta) : delta / 100;
      move(plane.planeOffset - steps * (event.shiftKey ? 0.1 : 1));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [editing, plane]);

  if (editing)
    return (
      <input
        className="plane-offset"
        type="number"
        inputMode="decimal"
        step="any"
        autoFocus
        aria-label="Plane offset in mm"
        defaultValue={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          if (Number.isFinite(event.target.valueAsNumber))
            move(event.target.valueAsNumber);
        }}
        onBlur={() => edit(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.target.blur();
        }}
      />
    );
  return (
    <button
      type="button"
      className="plane-offset"
      ref={track}
      title="Scroll or drag to offset · tap for exact mm"
      aria-label={`Plane offset ${value} mm`}
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          value,
        };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        const dx = event.clientX - start.x,
          dy = start.y - event.clientY;
        if (!start.axis) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
          start.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
        }
        const pixels = start.axis === "x" ? dx : dy;
        move(
          start.value +
            pixels * input.offsetMmPerPixel * (event.shiftKey ? 0.1 : 1),
        );
      }}
      onPointerUp={(event) => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        drag.current = null;
        if (!start.axis) edit(true);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onClick={(event) => {
        if (!event.detail) edit(true);
      }}
    >
      <MoveHorizontal size={15} /> {value} mm
    </button>
  );
}
