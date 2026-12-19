import { icons } from "../../config/drawing.js";
import React from "react";
import {
  Box,
  Camera,
  ScanLine,
  Triangle,
  WandSparkles,
  RotateCcw,
} from "lucide-react";
import { Button } from "./controls.jsx";
import { PlaneOffset } from "./PlaneOffset.jsx";

export function PlanePicker({ ui, engine, close }) {
  const kind = ui.placing || ui.kind || "Auto";
  const presets = [
    ["Auto", WandSparkles],
    ["Face", Box],
    ["3 points", Triangle],
    ["XY"],
    ["XZ"],
    ["YZ"],
  ];
  function choose(value) {
    engine.drawingPlane.planePreset(value);
    if (["Auto", "Face", "3 points"].includes(value)) close();
  }
  return (
    <div className="planePicker" role="group" aria-label="Drawing plane">
      {presets.map(([value, Icon]) => (
        <Button
          key={value}
          title={`Plane: ${value}`}
          icon={Icon}
          iconSize={icons.palette}
          aria-pressed={kind === value}
          active={kind === value}
          onClick={() => choose(value)}
        >
          {!Icon && value}
        </Button>
      ))}
      <Button
        title="Align plane to camera"
        icon={Camera}
        iconSize={icons.palette}
        active={kind === "View"}
        aria-pressed={kind === "View"}
        onClick={() => choose("View")}
      />
      <Button
        title="Look at plane"
        aria-keyshortcuts="Shift+F"
        disabled={!ui.plane}
        icon={ScanLine}
        iconSize={icons.palette}
        onClick={() => {
          engine.drawingPlane.facePlane();
          close();
        }}
      />
      <Button
        title="Reset plane offset"
        icon={RotateCcw}
        iconSize={icons.palette}
        disabled={!ui.plane || !ui.offsetMm}
        onClick={() => engine.drawingPlane.offsetPlane(0)}
      />
      {ui.plane ? (
        <PlaneOffset key={ui.planeKey} engine={engine} />
      ) : (
        <button
          className="plane-offset"
          disabled
          title="Set a plane to adjust depth"
        >
          — mm
        </button>
      )}
    </div>
  );
}
