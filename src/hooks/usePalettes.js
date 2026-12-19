import { codes, toolCodes } from "../shortcuts.js";
import { useEffect, useState } from "react";
import { input } from "../../config/drawing.js";

export function usePalettes(ref, canvas) {
  const [palette, setPalette] = useState(null);
  const showPlanes = (at) => {
    const engine = ref.current;
    if (!engine?.model || engine.drag) return;
    if (engine.tool !== "plane") engine.setTool("plane");
    setPalette(at);
  };
  useEffect(() => {
    let timer,
      consumed = false,
      held = null;
    const events = new AbortController();
    const on = (type, fn) =>
      window.addEventListener(type, fn, {
        capture: true,
        signal: events.signal,
      });
    const cancel = () => {
      clearTimeout(timer);
      held = null;
    };
    on("keydown", (e) => {
      if (ref.current?.previewing) return;
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Escape" && document.querySelector(".palette-shield")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setPalette(null);
        return;
      }
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if ([toolCodes.plane, codes.planeAlt].includes(e.code)) {
        cancel();
        held = e.code;
        timer = setTimeout(() => {
          held = null;
          showPlanes(ref.current.cursor || [innerWidth / 2, innerHeight / 2]);
        }, input.holdMs);
      } else if (e.key !== "Shift" && e.code !== "Space") {
        cancel();
      }
    });
    on("keyup", (e) => {
      if (held !== e.code) return;
      if (held === toolCodes.plane) ref.current.resetDepth();
      cancel();
    });
    on("pointerdown", (e) => {
      consumed = false;
      if (
        e.target === canvas.current &&
        document.querySelector(".planePicker")
      ) {
        // Orbit, pan and zoom without dismissing the plane controls.
        if (
          e.button === 1 ||
          (e.pointerType === "touch" && !ref.current.fingerDraw) ||
          ref.current.spaceHeld
        )
          return;
        if (e.button === 0) {
          setPalette(null);
          e.stopImmediatePropagation();
          return;
        }
      }
      if (e.button === 2 && held) return;
      if (
        held === toolCodes.plane &&
        e.target === canvas.current &&
        e.button === 0
      )
        ref.current.resetDepth();
      cancel();
      const planeButton = e.target.closest("[data-plane-hold]");
      const barrel =
        e.button === 2 &&
        e.target === canvas.current &&
        ref.current?.tool === "plane";
      if (barrel || (planeButton && (e.button === 0 || e.button === 2))) {
        timer = setTimeout(() => {
          consumed = true;
          showPlanes([e.clientX, e.clientY]);
        }, input.holdMs);
      }
    });
    on("contextmenu", (e) => {
      if (consumed) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (
        e.target.closest("[data-plane-hold]") ||
        (held && e.target === canvas.current)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cancel();
        showPlanes([e.clientX, e.clientY]);
      }
    });
    on("click", (e) => {
      if (consumed) {
        consumed = false;
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    });
    on("pointerup", () => {
      if (!held) cancel();
    });
    on("pointercancel", cancel);
    on("blur", (e) => {
      if (e.target === window) cancel();
    });
    return () => {
      events.abort();
      cancel();
    };
  }, []);
  const open = (at) => {
    if (ref.current?.model && !ref.current.drag) {
      setPalette(at);
    }
  };
  useEffect(() => {
    const show = (e) => {
      if (
        e.code === codes.palette &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      ) {
        e.preventDefault();
        open(ref.current?.cursor || [innerWidth / 2, innerHeight / 2]);
      }
    };
    window.addEventListener("keydown", show);
    return () => window.removeEventListener("keydown", show);
  }, []);
  return { palette, setPalette, open };
}

export function dockPosition() {
  return [input.popupInsetPx, innerHeight - input.popupInsetPx];
}
