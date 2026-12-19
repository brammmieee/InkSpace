import { keys } from "../../config/shortcuts.js";
import React, { useEffect, useRef, useState } from "react";
import {
  Pencil,
  Keyboard,
  Upload,
  X,
  Settings,
  Palette,
  RefreshCw,
  Maximize,
  Minimize,
  RotateCw,
} from "lucide-react";
import { api } from "../api.js";
import { Button } from "./controls.jsx";
import { Devices } from "./Devices.jsx";
import { themes, applyTheme } from "../themes.js";

function Import({ go, fail, compact }) {
  const ref = useRef();
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept=".glb,.urdf,.stl"
        multiple
        hidden
        onChange={async (e) => {
          const files = Array.from(e.target.files);
          if (!files.length) return;
          try {
            const file =
              files.length === 1 && /\.glb$/i.test(files[0].name)
                ? files[0]
                : await (
                    await import("../scene/urdf.js")
                  ).importAssembly(files);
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
        title="Import GLB or URDF with STL files"
        onClick={() => ref.current.click()}
      >
        {!compact && "Import GLB / URDF"}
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
  access,
  update,
}) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const [settings, showSettings] = useState(false);
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  return (
    <header>
      <div className="project-row">
        <div className="brand">
          <img className="logo" src="/icon.svg" alt="" />
          InkSpace
        </div>
        <Button
          icon={Settings}
          title="Settings"
          data-update={update.available || undefined}
          active={settings}
          aria-expanded={settings}
          aria-controls="project-settings"
          onClick={() => showSettings(!settings)}
        />
        {sketch && (
          <Button
            title="Close drawer"
            shortcut={keys.sidebar}
            icon={X}
            onClick={toggle}
          />
        )}
      </div>
      <div className="project-row project-actions">
        {sketch && (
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
        )}
        <Import go={go} fail={fail} compact={!!sketch} />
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
      </div>
      <div
        id="project-settings"
        role="group"
        aria-label="Settings"
        hidden={!settings}
      >
        <label>
          <Palette size={16} /> Theme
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
        </label>
        <Devices {...{ fail, clients, online, access }} />
        {document.fullscreenEnabled && (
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
          >
            {fullscreen ? "Exit full screen" : "Full screen"}
          </Button>
        )}
        <Button icon={Keyboard} title="Keyboard shortcuts" onClick={help}>
          Keyboard shortcuts
        </Button>
        <Button
          icon={RefreshCw}
          title={update.available ? "Reload to update" : "Check for updates"}
          active={update.available}
          onClick={update.action}
        >
          {update.available ? "Reload to update" : "Check for updates"}
        </Button>
        {update.status && <small role="status">{update.status}</small>}
        {!update.available && (
          <Button
            icon={RotateCw}
            title="Reload InkSpace"
            onClick={update.reload}
          >
            Reload InkSpace
          </Button>
        )}
      </div>
    </header>
  );
}
