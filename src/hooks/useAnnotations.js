import { useEffect, useMemo, useState } from "react";
import { assignMarks, groupMarks } from "../../shared/annotations.js";
import { colors } from "../../config/drawing.js";

const cycle = Object.values(colors);
export function useAnnotations(ref, strokes, annotations, change, record) {
  const { pending, groups } = useMemo(
    () => groupMarks(strokes, annotations),
    [strokes, annotations],
  );
  const [editor, setEditor] = useState(null);
  const [selected, select] = useState(null);
  const [adding, setAdding] = useState(null);
  const [hidden, restoreNotes] = useState(new Set());
  const [markers, setMarkers] = useState(false);
  const active = groups.find(
    (g) => g.id === adding && g.status === "open" && !hidden.has(g.id),
  );
  const nextNumber = annotations.reduce(
    (next, n) => Math.max(next, n.number + 1),
    1,
  );
  function color(value) {
    ref.current.color = value;
    ref.current.update({ color: value });
  }
  function advance(value) {
    color(cycle[(cycle.indexOf(value) + 1) % cycle.length]);
  }
  useEffect(() => {
    if (pending.marks.length) color(pending.marks.at(-1).color);
    else if (groups.length) advance(groups.at(-1).color);
  }, []);
  function save(marks, notes) {
    change(marks, undefined, notes);
  }
  function update(id, fields) {
    save(
      strokes,
      annotations.map((note) =>
        note.id === id ? { ...note, ...fields } : note,
      ),
    );
  }
  function hide(next) {
    record({ hiddenNotes: hidden });
    restoreNotes(next);
  }
  function show(id) {
    if (!hidden.has(id)) return;
    const next = new Set(hidden);
    next.delete(id);
    hide(next);
  }
  function recall(group) {
    if (active && active.id !== group.id) finish();
    select(group.id);
    show(group.id);
    if (group.marks.length) ref.current.recallStroke(group.marks.at(-1));
  }
  function add(group) {
    recall(group);
    const mode = group.marks.at(-1)?.mode;
    ref.current.setTool(mode ?? ref.current.pencil);
    setAdding(group.id);
    color(group.color);
  }
  function finish() {
    if (active) advance(active.color);
    setAdding(null);
    select(null);
  }
  function edit(group = pending) {
    if (!group.id && !group.marks.length) return;
    if (active && !group.id) finish();
    const engine = ref.current;
    const [x, y] = engine.cursor ?? [engine.w / 2, engine.h / 2];
    setEditor({
      x,
      y,
      id: group.id,
      text: group.id ? group.text : "",
      strokes,
      annotations,
    });
  }
  function submit(text) {
    setEditor(null);
    if (!text.trim()) return;
    // A remote edit can arrive while the user is typing.
    if (editor.strokes !== strokes || editor.annotations !== annotations) {
      ref.current.update({
        hint: "Sketch changed · review marks before annotating",
      });
      return;
    }
    if (editor.id) return update(editor.id, { text: text.trim() });
    const note = {
      id: crypto.randomUUID(),
      number: nextNumber,
      text: text.trim(),
      status: "open",
      color: pending.marks[0].color,
    };
    save(
      assignMarks(
        strokes,
        pending.marks.map((m) => m.id),
        note,
      ),
      [...annotations, note],
    );
    advance(note.color);
    select(null);
  }
  function remove(id) {
    save(
      strokes.filter((s) => s.annotation !== id),
      annotations.filter((n) => n.id !== id),
    );
    select(null);
  }
  function move(mark, target) {
    save(
      assignMarks(
        strokes,
        [mark.id],
        groups.find((g) => g.id === target),
      ),
      annotations,
    );
  }
  function toggle(id) {
    if (hidden.has(id)) show(id);
    else hide(new Set([...hidden, id]));
  }
  function isolate(id) {
    hide(new Set(groups.filter((g) => g.id !== id).map((g) => g.id)));
  }
  function toggleAll() {
    hide(hidden.size ? new Set() : new Set(groups.map((g) => g.id)));
  }
  function resolveAll() {
    save(
      strokes,
      annotations.map((g) => ({ ...g, status: "resolved" })),
    );
  }
  function clear() {
    if (
      window.confirm(
        "Clear all annotations and pending marks? You can undo this.",
      )
    ) {
      save([], []);
      restoreNotes(new Set());
      select(null);
    }
  }
  useEffect(() => {
    const engine = ref.current;
    if (adding && !active) setAdding(null);
    if (selected && !groups.some((g) => g.id === selected)) select(null);
    Object.assign(engine, {
      restoreNotes,
      hiddenNotes: hidden,
      selectedNote: selected,
      addTo: active?.id,
      markers,
    });
    engine.paint();
  }, [hidden, selected, active?.id, adding, markers, groups]);
  function annotate() {
    if (active) return finish();
    if (pending.marks.length) edit();
    else ref.current.update({ hint: "Draw marks first, then press Enter" });
  }
  useEffect(() => {
    const key = (e) => {
      const engine = ref.current;
      if (
        editor ||
        !engine?.model ||
        engine.drag ||
        engine.measure ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
        document.querySelector(".shade,.palette-shield,.planePicker")
      )
        return;
      if (e.key === "Enter") annotate();
      else if (e.key === "Delete" && selected) remove(selected);
      else if (e.key === "Escape" && (selected || active)) finish();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  return {
    groups,
    pending,
    editor,
    cancel: () => setEditor(null),
    submit,
    selected,
    active,
    add,
    finish,
    annotate,
    edit,
    remove,
    move,
    update,
    recall,
    hidden,
    toggle,
    isolate,
    toggleAll,
    resolveAll,
    clear,
    markers,
    setMarkers,
  };
}
