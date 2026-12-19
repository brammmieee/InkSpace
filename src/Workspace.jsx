import { keys } from "../config/shortcuts.js";
import { dockPosition } from "./hooks/usePalettes.js";
import React, { useEffect, useRef, useState } from "react";
import { PanelRight, CloudCheck, Maximize, Minimize } from "lucide-react";
import { Button } from "./ui/controls.jsx";
import { SketchPanel } from "./ui/SketchPanel.jsx";
import { Outliner } from "./ui/Outliner.jsx";
import { ToolDock } from "./ui/ToolDock.jsx";
import { PlaneOffset } from "./ui/PlaneOffset.jsx";
import { ViewControls } from "./ui/ViewControls.jsx";
import { Motion } from "./ui/Motion.jsx";
import { Palette } from "./Palette.jsx";
import { usePalettes } from "./hooks/usePalettes.js";
import { useHistory } from "./hooks/useHistory.js";
import { useAnnotations } from "./hooks/useAnnotations.js";
import { NoteEditor } from "./ui/Annotations.jsx";
import { Viewport } from "./viewport.js";
import { icons, brush, input } from "../config/drawing.js";

function FullscreenButton({ fail }) {
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  return (
    <div className="fullscreen-dock dock">
      <Button
        icon={fullscreen ? Minimize : Maximize}
        title={fullscreen ? "Exit full screen" : "Full screen"}
        onClick={async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else
              await document.documentElement.requestFullscreen({
                navigationUI: "hide",
              });
          } catch (error) {
            fail(error.message);
          }
        }}
      />
    </div>
  );
}

const initial = {
  ...brush,
  hidden: new Set(),
  selected: new Set(),
  items: [],
  ready: false,
};
export function Workspace({
  menu,
  build,
  updateAvailable,
  toggle,
  online,
  project,
  sketch,
  go,
  view,
  side,
  fail,
  proposals,
  compare,
  activate,
  busy,
}) {
  const canvas = useRef(),
    overlay = useRef(),
    ref = useRef();
  const [ui, set] = useState(initial),
    [motion, preview] = useState(false),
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
              if (motion) return;
              open([e.clientX, e.clientY]);
            }}
          />
          <canvas className="overlay" ref={overlay} />
          {document.fullscreenEnabled && <FullscreenButton fail={fail} />}
          {motion ? (
            <Motion engine={engine} close={() => preview(false)} />
          ) : (
            <>
              {ui.tool === "plane" && ui.plane && !palette && (
                <div className="offset-dock dock">
                  <PlaneOffset key={ui.planeKey} engine={engine} />
                </div>
              )}
              <ToolDock
                notes={notes}
                build={build}
                {...{ ui, engine, undo, redo }}
                open={() => open(dockPosition())}
                canUndo={canUndo}
                canRedo={canRedo}
              />
              {ui.tool === "plane" && ui.placing && !palette && (
                <div className="hint">
                  {ui.placing === "Face"
                    ? "Pick a face"
                    : `Pick point ${ui.picks + 1} of 3`}
                </div>
              )}
              {!ui.ready && <div className="loading">Loading geometry…</div>}
              <div className="project-dock dock">
                {save !== "Saved" ? (
                  <small>{save}</small>
                ) : (
                  build.state && (
                    <small>
                      {build.state === "running"
                        ? "Building…"
                        : build.state === "ready"
                          ? "Review build"
                          : "Check build"}
                    </small>
                  )
                )}
                <Button
                  title="Toggle sidebar"
                  active={side}
                  aria-expanded={side}
                  aria-controls={side ? "workspace-sidebar" : undefined}
                  data-update={updateAvailable || undefined}
                  shortcut={keys.sidebar}
                  icon={PanelRight}
                  onClick={toggle}
                >
                  <span>
                    {
                      project.revisions.find((r) => r.id === sketch.revision)
                        ?.name
                    }
                  </span>
                  <i
                    style={{
                      background: online ? "var(--online)" : "var(--offline)",
                    }}
                  />
                </Button>
              </div>
              {ui.hint && <div className="hint">{ui.hint}</div>}
            </>
          )}
        </div>
      </main>
      {notes.editor && <NoteEditor notes={notes} />}
      {palette && !motion && (
        <Palette
          at={palette}
          {...{ ui, engine, patch }}
          close={() => setPalette(null)}
        />
      )}
      {side && !motion && (
        <aside id="workspace-sidebar">
          {menu}
          {build.controls}
          {!!engine?.motions?.length && (
            <button
              onClick={() => {
                if (engine.drag) return;
                engine.cancel();
                setPalette(null);
                preview(true);
                toggle();
              }}
            >
              Preview motion
            </button>
          )}
          <ViewControls {...{ ui, engine, compare, open, toggle }} />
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
        </aside>
      )}
    </>
  );
}
