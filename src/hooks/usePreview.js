import { useEffect } from "react";

export function usePreview(engine, close) {
  useEffect(() => {
    engine.previewing = true;
    const grid = engine.drawingPlane.grid;
    const visible = grid?.visible;
    if (grid) grid.visible = false;
    engine.ink.visible = false;
    engine.overlay.hidden = true;
    engine.highlight();
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      engine.previewing = false;
      engine.overlay.hidden = false;
      engine.ink.visible = true;
      if (grid) grid.visible = visible;
      if (!engine.dead) engine.highlight();
    };
  }, [engine]);
}
