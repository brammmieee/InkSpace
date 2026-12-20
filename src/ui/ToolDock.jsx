import { keys } from "../../config/shortcuts.js";
import { SelectionActions } from "./controls.jsx";
import React, { useState } from "react";
import {
  Pencil,
  Undo2,
  Redo2,
  Hand,
  MessageSquarePlus,
  Zap,
  Check,
} from "lucide-react";
import { modeById } from "../tools.js";
import { Button } from "./controls.jsx";

export function ToolDock({
  notes,
  build,
  ui,
  engine,
  open,
  undo,
  redo,
  canUndo,
  canRedo,
}) {
  const [finger, setFinger] = useState(false);
  const item = ui.items.find((m) => ui.selected.has(m.id));
  const { id, label: name, icon: Icon } = modeById(ui.tool);
  return (
    <div className="settings">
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
        title="Open Build"
        data-update={build.state || undefined}
        aria-haspopup="dialog"
        icon={Zap}
        disabled={!ui.ready || !build.show}
        onClick={build.show}
      />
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
