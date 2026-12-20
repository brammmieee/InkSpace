import React, { useEffect, useRef, useState } from "react";

const minimum = 300;
const limit = () => Math.max(minimum, Math.floor(window.innerWidth * 0.72));

export function DrawerFrame({ chat, panels, hidden, children }) {
  const [max, setMax] = useState(limit);
  const [widths, setWidths] = useState(() => ({
    chat: Number(localStorage.getItem("InkSpace.width.chat")) || 480,
    tools: Number(localStorage.getItem("InkSpace.width.tools")) || minimum,
  }));
  const drag = useRef(null);
  const mode = chat ? "chat" : "tools";
  const clamp = (value) => Math.round(Math.max(minimum, Math.min(max, value)));
  const width = clamp(widths[mode]);
  useEffect(() => {
    const resize = () => setMax(limit());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function change(value, persist = true) {
    const next = clamp(value);
    setWidths((previous) => ({ ...previous, [mode]: next }));
    if (persist) localStorage.setItem(`InkSpace.width.${mode}`, String(next));
  }
  function reset() {
    change(chat ? 480 : minimum);
  }
  return (
    <div
      className="drawer-frame"
      hidden={hidden}
      style={{ "--drawer-width": `${width}px` }}
    >
      <div
        className="drawer-resize"
        role="separator"
        aria-label="Resize drawers"
        aria-controls="drawer-panels"
        aria-orientation="vertical"
        aria-valuemin={minimum}
        aria-valuemax={max}
        aria-valuenow={width}
        aria-valuetext={`${width} pixels`}
        tabIndex={0}
        title="Drag to resize · Double-click to reset"
        onDoubleClick={reset}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 64 : 16;
          if (e.key === "ArrowLeft") change(width + step);
          else if (e.key === "ArrowRight") change(width - step);
          else if (e.key === "Home") change(minimum);
          else if (e.key === "End") change(max);
          else if (e.key === "Enter") reset();
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, right: e.clientX + width };
        }}
        onPointerMove={(e) => {
          if (drag.current?.id === e.pointerId)
            change(drag.current.right - e.clientX, false);
        }}
        onPointerUp={(e) => {
          if (drag.current?.id === e.pointerId)
            change(drag.current.right - e.clientX);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      />
      <div className="drawer-panels" id="drawer-panels" ref={panels}>
        {children}
      </div>
    </div>
  );
}
