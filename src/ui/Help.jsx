import { keys, toolKeys, viewKeys, numpad } from "../../config/shortcuts.js";
import React from "react";
import { Keyboard, X } from "lucide-react";
import { Button } from "./controls.jsx";

export function Help({ close }) {
  return (
    <div className="shade" onClick={close}>
      <article onClick={(e) => e.stopPropagation()}>
        <h3>
          <Keyboard />
          Shortcuts
          <div className="spacer" />
          <Button title="Close" icon={X} onClick={close} />
        </h3>
        {[
          [`Right-click · ${keys.palette}`, "Drawing palette"],
          [`Hold ${toolKeys.plane} or 3D plane`, "Plane presets at the pen"],
          [`Right-click in plane mode`, "Palette and plane presets"],
          [`Space + pen · Middle drag`, "Orbit"],
          [`Add Shift / Ctrl`, "Pan / zoom"],
          [
            `${toolKeys.select} · ${toolKeys.surface} · ${toolKeys.erase}`,
            "Select / surface pencil / eraser",
          ],
          [`Shift + click`, "Add or remove a part in Select"],
          [
            `${keys.hide} · Shift+${keys.hide} · Alt+${keys.hide}`,
            "Hide selected / isolate / show all",
          ],
          [
            `${toolKeys.plane} · ${toolKeys.view} · ${toolKeys.measure}`,
            "3D plane / view pencil / measure",
          ],
          [
            `${viewKeys.Front} · ${viewKeys.Right} · ${viewKeys.Top}`,
            "Front / right / top · Shift reverses",
          ],
          [
            `${keys.projection} · ${keys.frame} · ${keys.reset}`,
            "Projection / frame all / reset view",
          ],
          [
            `${numpad.Front} · ${numpad.Right} · ${numpad.Top} numpad`,
            "Front / right / top · Ctrl reverses",
          ],
          [`${numpad.projection} · . numpad`, "Projection / frame selection"],
          [`Home`, "Frame visible parts"],
          [`${keys.quick} + drag`, "Quick draw with last pencil"],
          [
            `${keys.sidebar} or ${keys.sidebarAlt} · ${toolKeys.plane} or ${keys.planeAlt}`,
            "Toggle menu buttons / 3D plane pencil",
          ],
          [keys.release, "Pick a face when no plane is set"],
          [`Shift + ${keys.release}`, "Look at plane"],
          [`${toolKeys.plane} then tap`, "Set fresh plane depth"],
          [`Hold ${keys.release} + drag ↕`, "Adjust plane offset"],
          [
            `Shift + click · ${keys.release}`,
            "Move plane to a point / release",
          ],
          [`Alt + click`, "Align plane to model face"],
          [`Ctrl while drawing`, "Snap 3D endpoint to surface"],
          [`${toolKeys.edit}`, "Edit 3D strokes · drag to reshape"],
          [
            `${keys.grab} · ${keys.rotate}`,
            "Grab / rotate locally near cursor",
          ],
          [`Enter`, "Label pending marks / finish adding"],
          [`Ctrl + Enter`, "Build with linked agent"],
          [`Delete`, "Delete selected annotation"],
          [`Enter · Esc`, "Confirm / cancel"],
          [`${keys.undo} · ${keys.redo}`, "Undo / redo"],
        ].map(([shortcut, description]) => (
          <div className="row" key={description}>
            <kbd>{shortcut}</kbd>
            {description}
          </div>
        ))}
      </article>
    </div>
  );
}
