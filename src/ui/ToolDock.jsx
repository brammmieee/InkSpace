import { keys } from "../../config/shortcuts.js";
import { dockPosition } from "../hooks/usePalettes.js";
import { SelectionActions } from "./controls.jsx";
import React, { useState } from "react";
import {
  Pencil,
  Undo2,
  Redo2,
  Grid2x2,
  Hand,
  MessageSquarePlus,
  Check,
} from "lucide-react";
import { modeById } from "../tools.js";
import { Button } from "./controls.jsx";

export function ToolDock({
  notes,
  ui,
  engine,
  open,
  undo,
  redo,
  canUndo,
  canRedo,
  planeMenu,
  showPlanes,
}) {
  const [finger, setFinger] = useState(false);
  const item = ui.items.find((m) => ui.selected.has(m.id));
  const { id, label: name, icon: Icon } = modeById(ui.tool);
  return (
    <div className="settings dock">
      <Button
        icon={Icon}
        title="Drawing palette"
        data-plane-hold={id === "plane" ? "" : undefined}
        shortcut={keys.palette}
        disabled={!ui.ready}
        onClick={open}
      >
        {name}
        <i style={{ background: ui.color }} />
      </Button>
      {id === "plane" && (
        <Button
          title="Plane settings"
          icon={Grid2x2}
          active={planeMenu}
          aria-expanded={planeMenu}
          onClick={() => showPlanes(dockPosition())}
        />
      )}
      <Button
        title="Finger drawing"
        className={"finger " + (finger ? "active" : "")}
        active={finger}
        aria-pressed={finger}
        icon={finger ? Pencil : Hand}
        disabled={!ui.ready}
        onClick={() => {
          engine.fingerDraw = !finger;
          setFinger(!finger);
          engine.update({
            hint: finger
              ? "Finger: orbit · Pinch to zoom"
              : "Finger: use active tool",
          });
        }}
      />
      {id === "select" && item && (
        <div className="selection-actions dock">
          <span className="selection">
            {ui.selected.size > 1 ? `${ui.selected.size} selected` : item.name}
          </span>
          <SelectionActions
            compact
            engine={engine}
            selected={ui.selected}
            hidden={ui.hidden}
          />
        </div>
      )}
      <span className="separator" />
      {(notes.active || notes.pending.marks.length > 0) && (
        <Button
          title={
            notes.active ? "Finish adding marks" : "Annotate pending marks"
          }
          icon={notes.active ? Check : MessageSquarePlus}
          onClick={notes.annotate}
          active={!!notes.active}
        >
          {notes.active
            ? `#${notes.active.number}`
            : notes.pending.marks.length}
        </Button>
      )}
      <Button
        icon={Undo2}
        title="Undo (Ctrl Z)"
        shortcut={keys.undo}
        disabled={!canUndo}
        onClick={undo}
      />
      <Button
        title="Redo"
        shortcut={keys.redo}
        icon={Redo2}
        disabled={!canRedo}
        onClick={redo}
      />
    </div>
  );
}
