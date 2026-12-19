import { keys } from "../../config/shortcuts.js";
import React from "react";
import {
  Box,
  Grid2x2,
  ScanLine,
  Triangle,
  WandSparkles,
  Check,
} from "lucide-react";
import { Button } from "./controls.jsx";
import { icons } from "../../config/drawing.js";

export function PlanePicker({ ui, engine, at, close }) {
  const kind = ui.placing || ui.kind || "Auto";
  const presets = [
    ["View", "View", ScanLine],
    ["Face", "Face", Box],
    ["3 points", "3 points", Triangle],
    ["XY", "Horizontal"],
    ["XZ", "Front"],
    ["YZ", "Side"],
  ];
  function choose(value) {
    engine.drawingPlane.planePreset(value);
    if (["Auto", "Face", "3 points"].includes(value)) close();
  }
  return (
    <div
      className="planePicker"
      role={at ? "dialog" : "group"}
      aria-label="Drawing plane"
      style={at ? { "--x": `${at[0]}px`, "--y": `${at[1]}px` } : undefined}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="plane-title">
        <Grid2x2 size={icons.button} /> Drawing plane{" "}
        <span className="spacer" />
        <Button
          title="Release plane (F)"
          icon={WandSparkles}
          shortcut={kind !== "Auto" ? keys.release : undefined}
          active={kind === "Auto"}
          onClick={() => choose("Auto")}
        >
          Auto
        </Button>
        {at && <Button title="Done" icon={Check} onClick={close} />}
      </div>
      <div className="plane-grid">
        {presets.map(([value, label, Icon]) => (
          <button
            key={value}
            title={`Plane: ${value}`}
            aria-pressed={kind === value}
            className={kind === value ? "active" : ""}
            onClick={() => choose(value)}
          >
            {Icon ? <Icon size={icons.palette} /> : <strong>{value}</strong>}
            {label}
            {value === "Face" &&
              kind === "Auto" &&
              engine.meshes.length > 0 && (
                <span className="keycap">{keys.release}</span>
              )}
          </button>
        ))}
      </div>
      {ui.plane ? (
        <div className="plane-options">
          <label>
            Offset{" "}
            <input
              key={ui.planeKey}
              type="number"
              step="1"
              aria-label="Plane offset in mm"
              defaultValue={engine.drawingPlane.planeOffset || 0}
              onChange={(e) =>
                engine.drawingPlane.offsetPlane(Number(e.target.value))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") e.target.blur();
              }}
            />{" "}
            mm
          </label>
          <Button
            title="Look at plane"
            shortcut={`Shift+${keys.release}`}
            icon={ScanLine}
            onClick={() => {
              engine.drawingPlane.facePlane();
              close();
            }}
          >
            Look at plane
          </Button>
        </div>
      ) : (
        <small>
          {ui.placing
            ? "Pick points on the model"
            : "Auto sets depth where you start drawing."}
        </small>
      )}
    </div>
  );
}
