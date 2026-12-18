import { keys } from "../../config/shortcuts.js";
import React, { useRef, useState } from "react";
import { Pencil, Keyboard, Upload, X } from "lucide-react";
import { api } from "../api.js";
import { Button } from "./controls.jsx";
import { Devices } from "./Devices.jsx";
import { themes, applyTheme } from "../themes.js";

function Import({ go, fail }) {
  const ref = useRef();
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept=".glb"
        hidden
        onChange={async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          try {
            const { id } = await api(
              `revision?name=${encodeURIComponent(file.name.replace(/\.glb$/i, ""))}`,
              "POST",
              file,
            );
            await go(id, true);
          } catch (err) {
            fail(err.message);
          } finally {
            e.target.value = "";
          }
        }}
      />
      <Button
        icon={Upload}
        title="Import GLB revision"
        onClick={() => ref.current.click()}
      >
        Import GLB
      </Button>
    </>
  );
}
export function ProjectMenu({
  project,
  sketch,
  go,
  online,
  fail,
  toggle,
  help,
  clients,
}) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  return (
    <header>
      <div className="brand">
        <img className="logo" src="/icon.svg" alt="" />
        InkSpace
      </div>
      {sketch && (
        <>
          <select
            aria-label="Model revision"
            value={sketch.revision}
            onChange={(e) =>
              go(
                project.sketches.findLast((s) => s.revision === e.target.value)
                  .id,
              )
            }
          >
            {project.revisions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </>
      )}
      {sketch && (
        <Button
          title="Close drawer"
          shortcut={keys.sidebar}
          icon={X}
          onClick={toggle}
        />
      )}
      <Devices {...{ fail, clients, online }} />
      <Import go={go} fail={fail} />
      <Button
        title="New blank canvas"
        icon={Pencil}
        onClick={async () => {
          try {
            await go((await api("blank", "POST", {})).id, true);
          } catch (error) {
            fail(error.message);
          }
        }}
      >
        {!sketch && "Sketch in 3D"}
      </Button>
      <select
        aria-label="Theme"
        title="Theme"
        value={theme}
        onChange={(e) => {
          applyTheme(e.target.value);
          setTheme(e.target.value);
        }}
      >
        {Object.keys(themes).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <Button icon={Keyboard} title="Keyboard shortcuts" onClick={help} />
    </header>
  );
}
