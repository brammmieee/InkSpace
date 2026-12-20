import { keys, viewKeys, numpad } from "../../config/shortcuts.js";
import React from "react";
import {
  Box,
  Orbit,
  Play,
  Camera,
  Video,
  GitCompareArrows,
  Maximize2,
  Square,
  PanelRightClose,
  PanelTopClose,
} from "lucide-react";
import { Button, DrawerSection } from "./controls.jsx";

export function ViewControls({ ui, engine, canCompare, hasModel, preview }) {
  return (
    <DrawerSection name="Camera">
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
        {(canCompare || !!engine?.motions?.length) && (
          <div className="camera-actions">
            {canCompare && (
              <Button
                icon={GitCompareArrows}
                title="Compare revisions"
                disabled={!ui.ready}
                onClick={() => preview("compare")}
              >
                Compare
              </Button>
            )}
            {!!engine?.motions?.length && (
              <Button
                icon={Play}
                title="Preview motion"
                onClick={() => preview("motion")}
              >
                Preview motion
              </Button>
            )}
          </div>
        )}
        <div className="camera-actions">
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
            Save image
          </Button>
          {hasModel && (
            <Button
              title="Save animation"
              icon={Video}
              disabled={!ui.ready}
              onClick={() => preview("save")}
            >
              Save animation
            </Button>
          )}
        </div>
      </div>
    </DrawerSection>
  );
}
