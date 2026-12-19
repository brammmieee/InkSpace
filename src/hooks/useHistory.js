import { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { surfaceDetail } from "../scene/surfaceDetail.js";

// One chronological history for local visibility changes and persisted ink.
// Serialize writes: every request needs the version returned by the preceding one.
export function useHistory(ref, sketch, busy, fail) {
  const undoStack = useRef([]),
    redoStack = useRef([]);
  const [strokes, setStrokes] = useState(sketch.strokes),
    [annotations, setAnnotations] = useState(sketch.annotations ?? []),
    [save, setSave] = useState("Saved");
  const version = useRef(sketch.version),
    queue = useRef(Promise.resolve());
  function persist(next, notes, imageId, image, detailImage) {
    setStrokes(next);
    setAnnotations(notes);
    setSave("Saving…");
    busy.current++;
    queue.current = queue.current.then(async () => {
      const data = await api("sketch/" + sketch.id, "PUT", {
        version: version.current,
        strokes: next,
        annotations: notes,
        imageId,
        image,
        detailImage,
      });
      version.current = data.version;
      busy.version = data.version;
    });
    queue.current
      .then(
        () => {
          if (busy.current === 1) setSave("Saved");
        },
        (err) => {
          busy.failed = true;
          setSave("Unsaved");
          fail(err.message);
        },
      )
      .finally(() => busy.current--);
  }
  function record(entry) {
    undoStack.current.push(entry);
    redoStack.current = [];
  }
  function change(next, id, notes = ref.current.annotations, normals) {
    const engine = ref.current;
    record({ strokes: engine.strokes, annotations: engine.annotations });
    engine.strokes = next;
    engine.annotations = notes;
    engine.paint();
    let detail;
    if (normals?.length) {
      try {
        detail = surfaceDetail(
          engine,
          next.find((s) => s.id === id),
          normals,
        );
      } catch (error) {
        console.warn("Could not capture surface detail", error);
      }
    }
    // The original camera render restores the canvas before the next frame.
    persist(next, notes, id, id ? engine.snapshot() : undefined, detail);
  }
  function travel(from, to) {
    if (!from.current.length) return;
    const entry = from.current.pop();
    const engine = ref.current;
    if (entry.hiddenNotes) {
      to.current.push({ hiddenNotes: engine.hiddenNotes });
      engine.restoreNotes(entry.hiddenNotes);
      return;
    }
    if (entry.visibility) {
      to.current.push({ visibility: engine.visibility() });
      engine.applyVisibility(entry.visibility);
      return;
    }
    const next = entry.strokes;
    to.current.push({
      strokes: engine.strokes,
      annotations: engine.annotations,
    });
    engine.strokes = next;
    engine.annotations = entry.annotations;
    engine.cancel();
    engine.choose(next.at(-1)?.id);
    persist(next, entry.annotations);
  }
  const undo = () =>
      undoStack.current.length
        ? travel(undoStack, redoStack)
        : strokes.length && change(strokes.slice(0, -1)),
    redo = () => travel(redoStack, undoStack);
  useEffect(() => {
    if (sketch.version <= version.current || busy.current || busy.failed)
      return;
    version.current = sketch.version;
    undoStack.current = [];
    redoStack.current = [];
    ref.current.strokes = sketch.strokes;
    ref.current.annotations = sketch.annotations ?? [];
    setAnnotations(ref.current.annotations);
    ref.current.paint();
    setStrokes(sketch.strokes);
  }, [sketch]);
  return {
    strokes,
    annotations,
    save,
    change,
    record,
    undo,
    redo,
    canUndo: !!undoStack.current.length || strokes.length > 0,
    canRedo: !!redoStack.current.length,
  };
}
