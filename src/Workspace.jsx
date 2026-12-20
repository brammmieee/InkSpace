import { dockPosition } from "./hooks/usePalettes.js";
import React, { useEffect, useRef, useState } from "react";
import { CloudCheck } from "lucide-react";
import { Sidebar } from "./ui/controls.jsx";
import { SketchPanel } from "./ui/SketchPanel.jsx";
import { Outliner } from "./ui/Outliner.jsx";
import { ToolDock } from "./ui/ToolDock.jsx";
import { PlaneOffset } from "./ui/PlaneOffset.jsx";
import { ViewControls } from "./ui/ViewControls.jsx";
import { Motion } from "./ui/Motion.jsx";
import { Compare } from "./ui/Compare.jsx";
import { Palette } from "./Palette.jsx";
import { usePalettes } from "./hooks/usePalettes.js";
import { useHistory } from "./hooks/useHistory.js";
import { useAnnotations } from "./hooks/useAnnotations.js";
import { NoteEditor } from "./ui/Annotations.jsx";
import { Viewport } from "./viewport.js";
import { icons, brush, input } from "../config/drawing.js";

const initial = {
  ...brush,
  hidden: new Set(),
  selected: new Set(),
  items: [],
  ready: false,
};
export function Workspace({
  settings,
  build,
  updateAvailable,
  online,
  project,
  sketch,
  go,
  view,
  side,
  fail,
  proposals,
  activate,
  busy,
}) {
  const canvas = useRef(),
    overlay = useRef(),
    ref = useRef();
  const [ui, set] = useState(initial),
    [mode, preview] = useState(null),
    [agent, setAgent] = useState(true);
  const patch = (change) => set((prev) => ({ ...prev, ...change }));
  const { palette, setPalette, open } = usePalettes(ref, canvas);
  const {
    strokes,
    annotations,
    save,
    change,
    record,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistory(ref, sketch, busy, fail);
  useEffect(() => {
    const engine = (ref.current = new Viewport(
      canvas.current,
      overlay.current,
      patch,
      change,
    ));
    engine.strokes = sketch.strokes;
    engine.annotations = sketch.annotations ?? [];
    engine.recordVisibility = (visibility) => record({ visibility });
    engine
      .load(
        sketch.revision,
        view.current,
        project.revisions.find((r) => r.id === sketch.revision)?.blank,
      )
      .then(() => {
        if (engine.dead) return;
        engine.paint();
        engine.highlight();
        if (!view.current && sketch.strokes.length)
          engine.restore(sketch.strokes.at(-1).view);
        if (new URLSearchParams(location.search).get("tool") === "plane") {
          engine.setTool("plane");
          engine.drawingPlane.planePreset("View");
          history.replaceState(null, "", location.pathname + location.hash);
        }
      })
      .catch((e) => fail(e.message));
    return () => {
      if (engine.model) view.current = engine.view();
      engine.destroy();
    };
  }, []);
  const engine = ref.current;
  const revisions = project.revisions.filter((r) => !r.blank);
  const current = revisions.find((r) => r.id === sketch.revision);
  function closePreview() {
    preview(null);
  }
  const notes = useAnnotations(ref, strokes, annotations, change, record);
  useEffect(() => {
    Object.assign(ref.current, { commit: change, undo, redo });
  });
  useEffect(() => {
    const e = ref.current;
    e.showAgent = agent;
    e.proposals = proposals;
    e.paint();
    e.highlight();
  }, [agent, proposals]);
  useEffect(() => {
    if (!ui.hint) return;
    const t = setTimeout(() => patch({ hint: "" }), input.hintMs);
    return () => clearTimeout(t);
  }, [ui.hint]);
  return (
    <>
      <main>
        <div className={"stage " + ui.tool}>
          <canvas
            ref={canvas}
            onContextMenu={(e) => {
              e.preventDefault();
              if (mode) return;
              open([e.clientX, e.clientY]);
            }}
          />
          <canvas className="overlay" ref={overlay} />
          {mode === "compare" ? (
            <Compare
              {...{ engine, revisions, current, fail }}
              original={build.original}
              close={closePreview}
            />
          ) : mode ? (
            <Motion
              engine={engine}
              exporting={mode === "save"}
              fail={fail}
              close={closePreview}
            />
          ) : (
            <>
              {ui.planeActive && ui.plane && !palette && (
                <div className="offset-dock dock">
                  <PlaneOffset key={ui.planeKey} engine={engine} />
                </div>
              )}
              {ui.tool === "plane" && ui.placing && !palette && (
                <div className="hint">
                  {ui.placing === "Face"
                    ? "Pick a face"
                    : `Pick point ${ui.picks + 1} of 3`}
                </div>
              )}
              {!ui.ready && <div className="loading">Loading geometry…</div>}
              {(!online || save !== "Saved" || build.state) && (
                <small className="workspace-status dock" role="status">
                  {!online
                    ? "Offline"
                    : save !== "Saved"
                      ? save
                      : build.state === "running"
                        ? "Building…"
                        : build.state === "ready"
                          ? "Review build"
                          : "Check build"}
                </small>
              )}
              {ui.hint && <div className="hint">{ui.hint}</div>}
            </>
          )}
        </div>
      </main>
      {notes.editor && <NoteEditor notes={notes} />}
      {palette && !mode && (
        <Palette
          at={palette}
          {...{ ui, engine, patch }}
          close={() => setPalette(null)}
        />
      )}
      {!mode && (
        <Sidebar
          side={side}
          tools={
            <ToolDock
              {...{
                notes,
                build,
                ui,
                engine,
                undo,
                redo,
                canUndo,
                canRedo,
              }}
              open={() => open(dockPosition())}
            />
          }
          updateAvailable={updateAvailable}
          chat={build.chat}
          agent={build.agent}
        >
          {settings}
          <ViewControls
            {...{ ui, engine }}
            canCompare={current && revisions.length > 1}
            hasModel={!!current}
            preview={(mode) => {
              if (engine.drag) return;
              engine.cancel();
              setPalette(null);
              preview(mode);
            }}
          />
          <Outliner {...ui} engine={engine} />
          <SketchPanel
            notes={notes}
            {...{
              project,
              sketch,
              go,
              engine,
              strokes,
              fail,
              proposals,
              agent,
              setAgent,
              activate,
            }}
            focus={ui.focus}
            remove={(id) => change(strokes.filter((s) => s.id !== id))}
          />
          <footer>
            {ui.items.length - ui.hidden.size} visible
            <div className="spacer" />
            <CloudCheck size={icons.small} />
            {save}
          </footer>
        </Sidebar>
      )}
    </>
  );
}
