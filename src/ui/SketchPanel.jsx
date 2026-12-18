import React, { useState } from "react";
import {
  Pencil,
  Plus,
  Link2,
  History,
  Sparkles,
  SquarePen,
  X,
  Pin,
} from "lucide-react";
import { api } from "../api.js";
import { Annotations } from "./Annotations.jsx";
import { Button, Visibility, DrawerSection } from "./controls.jsx";
import { icons } from "../../config/drawing.js";

export function SketchPanel({
  notes,
  project,
  sketch,
  go,
  engine,
  strokes,
  focus,
  remove,
  fail,
  proposals,
  agent,
  setAgent,
  activate,
}) {
  const [tab, setTab] = useState("Sketch");
  const active = project.active === sketch.id;
  return (
    <DrawerSection
      name="Review"
      icon={SquarePen}
      summary={sketch.name}
      className="review"
    >
      <div className="tabs">
        {[
          ["Sketch", SquarePen],
          ["Agent", Sparkles],
          ["History", History],
        ].map(([label, icon]) => (
          <Button
            key={label}
            title={label}
            icon={icon}
            active={tab === label}
            onClick={() => setTab(label)}
          >
            {label}
            {label === "Agent" &&
              proposals.length > 0 &&
              ` (${proposals.length})`}
          </Button>
        ))}
      </div>
      {tab === "Sketch" && (
        <>
          <div className="row sketchname">
            <strong>{sketch.name}</strong>
            <div className="spacer" />
            <Button
              title={active ? "Active MCP sketch" : "Make active for MCP"}
              icon={active ? Link2 : Pin}
              active={active}
              onClick={activate}
            >
              {active ? "MCP active" : "Set active"}
            </Button>
          </div>
          <div className="list">
            {!strokes.length && !notes.groups.length && (
              <div className="empty">
                <Pencil size={icons.empty} />
                <b>No marks yet</b>
                <span>
                  Hold D and drag on the model
                  <br />
                  to make your first mark.
                </span>
              </div>
            )}
            <Annotations {...{ notes, engine, focus, remove }} />
          </div>
          <button
            className="new"
            onClick={async () => {
              const name = prompt(
                "New sketch name",
                `Sketch ${project.sketches.length + 1}`,
              );
              if (name?.trim())
                try {
                  await go(
                    (
                      await api("new", "POST", {
                        revision: sketch.revision,
                        name,
                      })
                    ).id,
                  );
                } catch (e) {
                  fail(e.message);
                }
            }}
          >
            <Plus size={icons.button} />
            New sketch
          </button>
        </>
      )}
      {tab === "Agent" && (
        <>
          <div className="row sketchname">
            Suggestions
            <div className="spacer" />
            <Visibility
              title="Toggle proposals"
              visible={agent}
              onClick={() => setAgent(!agent)}
            />
          </div>
          <div className="list">
            {!proposals.length && (
              <p>
                Ask OpenCode to review your marks. Suggested lines and
                highlights appear on this separate layer.
              </p>
            )}
            {proposals.map((p) => (
              <div className="row proposal" key={p.id}>
                {p.annotation &&
                  notes.groups
                    .filter((g) => g.id === p.annotation)
                    .map((group) => (
                      <Button
                        key={group.id}
                        title={group.text}
                        onClick={() => {
                          notes.recall(group);
                          setTab("Sketch");
                        }}
                      >
                        #{group.number}
                      </Button>
                    ))}
                <i />
                {p.label}
                <div className="spacer" />
                <Button
                  icon={X}
                  title="Dismiss proposal"
                  onClick={() =>
                    api(`proposal/${sketch.id}/${p.id}`, "DELETE").catch((e) =>
                      fail(e.message),
                    )
                  }
                />
              </div>
            ))}
          </div>
        </>
      )}
      {tab === "History" && (
        <div className="list">
          {project.revisions
            .slice()
            .reverse()
            .map((r) => (
              <React.Fragment key={r.id}>
                <h4>{r.name}</h4>
                {project.sketches
                  .filter((s) => s.revision === r.id)
                  .map((s) => (
                    <Button
                      key={s.id}
                      title={s.name}
                      active={sketch.id === s.id}
                      onClick={() => go(s.id)}
                      icon={s.id === project.active ? Link2 : SquarePen}
                    >
                      {s.name}
                    </Button>
                  ))}
              </React.Fragment>
            ))}
        </div>
      )}
    </DrawerSection>
  );
}
