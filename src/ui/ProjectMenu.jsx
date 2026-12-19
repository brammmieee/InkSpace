import { keys } from "../../config/shortcuts.js";
import React, { useRef, useState } from "react";
import {
  Pencil,
  Folder,
  Keyboard,
  Upload,
  X,
  Settings,
  Palette,
  RefreshCw,
  RotateCw,
} from "lucide-react";
import { api } from "../api.js";
import { Button, DrawerSection } from "./controls.jsx";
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
        {compact ? "Import" : "Import GLB / URDF"}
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
  const settingsButton = (
    <Button
      icon={Settings}
      title="Settings"
      data-update={update.available || undefined}
      active={settings}
      aria-expanded={settings}
      aria-controls="project-settings"
      onClick={() => showSettings(!settings)}
    />
  );
  const revision = project.revisions.find(
    (r) => r.id === sketch?.revision,
  )?.name;
  const row = (
    <div className="project-row project-actions">
      {!sketch && (
        <div className="brand">
          <img className="logo" src="/icon.svg" alt="" />
          InkSpace
        </div>
      )}
      {sketch && (
        <div className="revision-picker">
          <span aria-hidden="true">{revision}</span>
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
        </div>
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
        {sketch ? "New" : "Sketch in 3D"}
      </Button>
      {!sketch && settingsButton}
    </div>
  );
  return (
    <header>
      {sketch ? (
        <DrawerSection
          name="Project"
          icon={Folder}
          summary={revision}
          actions={
            <>
              {settingsButton}
              <Button
                title="Close drawer"
                shortcut={keys.sidebar}
                icon={X}
                onClick={toggle}
              />
            </>
          }
        >
          {row}
        </DrawerSection>
      ) : (
        row
      )}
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
