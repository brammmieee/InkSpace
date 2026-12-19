import { keys, viewKeys, numpad } from "../../config/shortcuts.js";
import React from "react";
import {
  Box,
  Pencil,
  Camera,
  Orbit,
  Play,
  Maximize2,
  Palette as PaintPalette,
  Square,
  PanelRightClose,
  PanelTopClose,
} from "lucide-react";
import { modes, modeName } from "../tools.js";
import { Button, DrawerSection, ToolButton } from "./controls.jsx";

export function ViewControls({
  ui,
  engine,
  compare,
  open,
  toggle,
  previewMotion,
}) {
  return (
    <>
      <DrawerSection name="Drawing" icon={Pencil} summary={modeName(ui.tool)}>
        <div className="drawer-tools">
          {modes.map((tool) => (
            <ToolButton
              key={tool.id}
              {...{ tool, ui, engine }}
              afterSelect={() => {
                if (matchMedia("(pointer: coarse)").matches) toggle();
              }}
            />
          ))}
          <Button
            title="Open drawing palette"
            icon={PaintPalette}
            shortcut={keys.palette}
            disabled={!ui.ready}
            onClick={(e) => open([e.clientX, e.clientY])}
          >
            Palette
          </Button>
          <Button
            title="Save image"
            icon={Camera}
            disabled={!ui.ready}
            onClick={() => {
              const a = document.createElement("a");
              a.download = "InkSpace.jpg";
              a.href = engine.snapshot();
              a.click();
            }}
          >
            Save
          </Button>
        </div>
      </DrawerSection>
      <DrawerSection
        name="Camera"
        icon={Orbit}
        summary={ui.ortho ? "Orthographic" : "Perspective"}
      >
        <div className="viewControls">
          {Object.keys(viewKeys).map((name) => (
            <Button
              key={name}
              title={name}
              icon={
                { Front: Square, Right: PanelRightClose, Top: PanelTopClose }[
                  name
                ]
              }
              shortcut={viewKeys[name]}
              onClick={(e) => engine.axis(name, e.shiftKey || e.ctrlKey)}
            >
              {name}
            </Button>
          ))}
          <Button
            title="Frame all (Home)"
            icon={Maximize2}
            shortcut={keys.frame}
            onClick={() => engine.frame()}
          >
            Frame
          </Button>
          <Button
            title="Reset view"
            icon={Orbit}
            shortcut={keys.reset}
            onClick={() => engine.reset()}
          >
            Reset
          </Button>
          <Button
            title={`Switch projection (Numpad ${numpad.projection})`}
            icon={Box}
            shortcut={keys.projection}
            onClick={() => engine.project(!ui.ortho)}
          >
            {ui.ortho ? "Ortho" : "Persp"}
          </Button>
          {(compare || !!engine?.motions?.length) && (
            <div className="camera-actions">
              {compare}
              {!!engine?.motions?.length && (
                <Button
                  icon={Play}
                  title="Preview motion"
                  onClick={previewMotion}
                >
                  Preview motion
                </Button>
              )}
            </div>
          )}
        </div>
      </DrawerSection>
    </>
  );
}
