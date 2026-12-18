import React, { useEffect } from "react";
import { Check } from "lucide-react";
import { codes, toolByCode } from "./shortcuts.js";
import { colors, widths, icons } from "../config/drawing.js";
import { ToolButton } from "./ui/controls.jsx";
import { PlanePicker } from "./ui/PlanePicker.jsx";

import { modes } from "./tools.js";
export function Palette({ at, ui, engine, patch, close }) {
  useEffect(() => {
    const dismiss = (e) => {
      if (e.target.tagName === "INPUT" && e.key !== "Escape") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape" || e.code === codes.palette) {
        e.preventDefault();
        e.stopImmediatePropagation();
        close();
      } else if (
        toolByCode[e.code] ||
        [codes.sidebar, codes.sidebarAlt, codes.planeAlt].includes(e.code)
      ) {
        close();
      }
    };
    window.addEventListener("keydown", dismiss, true);
    return () => window.removeEventListener("keydown", dismiss, true);
  }, [close]);

  function choose(setting, value) {
    engine[setting] = value;
    patch({ [setting]: value });
  }

  return (
    <div
      className="palette-shield"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && e.button === 0) close();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div
        className="palette-group"
        style={{ "--x": `${at[0]}px`, "--y": `${at[1]}px` }}
      >
        <div role="dialog" aria-label="Drawing palette" className="palette">
          <div className="palette-tools" role="group" aria-label="Tools">
            {modes.map((tool) => (
              <ToolButton
                key={tool.id}
                {...{ tool, ui, engine }}
                compact
                afterSelect={close}
              />
            ))}
            <button title="Done" onClick={close}>
              <Check size={icons.palette} />
            </button>
          </div>
          <div className="palette-colors" role="group" aria-label="Color">
            {Object.entries(colors).map(([name, color]) => (
              <button
                key={color}
                title={name}
                aria-pressed={ui.color === color}
                onClick={() => choose("color", color)}
              >
                <i style={{ background: color }} />
              </button>
            ))}
          </div>
          <div
            className="palette-widths"
            role="group"
            aria-label="Stroke width"
          >
            {widths.map((width) => (
              <button
                key={width}
                title={`${width} px`}
                aria-pressed={ui.width === width}
                onClick={() => choose("width", width)}
              >
                <i style={{ background: ui.color, height: width }} />
                {width}
              </button>
            ))}
          </div>
        </div>
        {ui.tool === "plane" && (
          <PlanePicker ui={ui} engine={engine} close={close} />
        )}
      </div>
    </div>
  );
}
