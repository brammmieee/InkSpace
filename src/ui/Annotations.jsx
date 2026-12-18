import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Focus,
  Grid2x2,
  Camera,
  Plus,
  Trash2,
  Undo2,
  X,
  Hash,
} from "lucide-react";
import { Button, Visibility } from "./controls.jsx";
import { modeName } from "../tools.js";
import { limits, annotationStyle } from "../../config/drawing.js";

export function NoteEditor({ notes }) {
  const { editor, cancel, submit } = notes;
  const [text, setText] = useState(editor.text);
  return (
    <div
      className="shade note-shade"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <form
        className="note-editor"
        role="dialog"
        aria-label="Annotation"
        style={{
          "--x": `${editor.x}px`,
          "--y": `${editor.y}px`,
          "--gap": `${annotationStyle.editorGap}px`,
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") cancel();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
      >
        <input
          autoFocus
          aria-label="Annotation text"
          maxLength={limits.labelLength}
          placeholder={`Describe ${notes.pending.marks.length} mark(s)…`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button
          type="submit"
          title="Save annotation"
          disabled={!text.trim()}
          icon={Check}
        />
        <Button title="Cancel annotation" icon={X} onClick={cancel} />
      </form>
    </div>
  );
}

function MarkRow({ mark, index, notes, engine, focus, remove }) {
  const plane = mark.mode === "plane";
  return (
    <div className={"row " + (mark.id === focus ? "chosen" : "")}>
      <button
        className="part"
        title="Recall drawing view"
        aria-label={
          plane ? `Recall drawing view and plane ${index + 1}` : undefined
        }
        onClick={() => engine.recallStroke(mark)}
      >
        <i style={{ background: mark.color }} />
        <span>{mark.label || `${modeName(mark.mode)} ${index + 1}`}</span>
        {plane ? <Grid2x2 /> : <Camera />}
      </button>
      {!!notes.groups.length && (
        <select
          aria-label="Move mark"
          title="Move mark"
          value={mark.annotation ?? ""}
          onChange={(e) => {
            notes.move(mark, e.target.value);
            e.target.blur();
          }}
        >
          <option value="">Pending</option>
          {notes.groups.map((group) => (
            <option key={group.id} value={group.id}>
              #{group.number} {group.text}
            </option>
          ))}
        </select>
      )}
      <Button
        icon={Trash2}
        title="Delete stroke"
        onClick={() => remove(mark.id)}
      />
    </div>
  );
}

function Annotation({ group, notes, ...props }) {
  const [expanded, setExpanded] = useState(false);
  const { id, number, text, color, marks, status } = group;
  const resolved = status === "resolved";
  const hidden = notes.hidden.has(id);
  const selected = notes.selected === id;
  return (
    <div className="annotation">
      <div
        className={`row ${selected ? "chosen" : ""} ${resolved || hidden ? "dim" : ""}`}
      >
        <Button
          title="Toggle annotation"
          aria-expanded={expanded}
          icon={expanded ? ChevronDown : ChevronRight}
          onClick={() => setExpanded(!expanded)}
        />
        <button
          className="part"
          title={text}
          onClick={() => notes.recall(group)}
          onDoubleClick={() => notes.edit(group)}
        >
          <i style={{ background: color }} />
          <small>#{number}</small>
          <span>{text}</span>
        </button>
        <small>{marks.length}</small>
        {!resolved && (
          <Visibility
            title="Toggle annotation visibility"
            visible={!hidden}
            onClick={() => notes.toggle(id)}
          />
        )}
        <Button
          title={resolved ? "Reopen annotation" : "Resolve annotation"}
          icon={resolved ? Undo2 : Check}
          onClick={() =>
            notes.update(id, { status: resolved ? "open" : "resolved" })
          }
        />
      </div>
      {(expanded || selected) && (
        <div className="row note-actions">
          <Button
            title="Edit annotation"
            icon={Edit3}
            onClick={() => notes.edit(group)}
          >
            Edit
          </Button>
          {!resolved && (
            <>
              <Button
                title="Add marks"
                icon={Plus}
                active={notes.active?.id === id}
                onClick={() =>
                  notes.active?.id === id ? notes.finish() : notes.add(group)
                }
              >
                {notes.active?.id === id ? "Done" : "Add"}
              </Button>
              <Button
                title="Isolate annotation"
                icon={Focus}
                onClick={() => notes.isolate(id)}
              >
                Solo
              </Button>
            </>
          )}
          <div className="spacer" />
          <Button
            title="Delete annotation"
            icon={Trash2}
            onClick={() => notes.remove(id)}
          />
        </div>
      )}
      {expanded &&
        marks.map((mark, index) => (
          <MarkRow key={mark.id} {...{ ...props, notes, mark, index }} />
        ))}
    </div>
  );
}

export function Annotations({ notes, ...props }) {
  return (
    <>
      {!!notes.groups.length && (
        <div className="row note-actions">
          <Button
            title="Number markers"
            icon={Hash}
            active={notes.markers}
            onClick={() => notes.setMarkers(!notes.markers)}
          />
          <Button title="Toggle all annotations" onClick={notes.toggleAll}>
            {notes.hidden.size ? "Show all" : "Hide all"}
          </Button>
          <Button title="Resolve all annotations" onClick={notes.resolveAll}>
            Resolve all
          </Button>
          <Button title="Clear sketch marks" onClick={notes.clear}>
            Clear
          </Button>
        </div>
      )}
      {notes.pending.marks.length > 0 && (
        <div className="row">
          <button className="pending" onClick={() => notes.edit()}>
            Annotate {notes.pending.marks.length} pending{" "}
            {notes.active ? "" : "· Enter"}
          </button>
          {!notes.groups.length && (
            <Button
              title="Clear sketch marks"
              icon={Trash2}
              onClick={notes.clear}
            />
          )}
        </div>
      )}
      {notes.pending.marks.map((mark, index) => (
        <MarkRow key={mark.id} {...{ ...props, notes, mark, index }} />
      ))}
      {notes.groups.map((group) => (
        <Annotation key={group.id} {...{ ...props, group, notes }} />
      ))}
    </>
  );
}
