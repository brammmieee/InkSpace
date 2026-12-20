import React, { useEffect, useRef, useState } from "react";
import {
  Pencil,
  Keyboard,
  Maximize,
  Minimize,
  Upload,
  Settings,
  Palette,
  RefreshCw,
  RotateCw,
  FolderPlus,
} from "lucide-react";
import { api, projectBase } from "../api.js";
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
function Projects({ canSwitch, fail }) {
  const [list, setList] = useState(null);
  const [creating, show] = useState(false);
  const [pending, wait] = useState(false);
  const [name, type] = useState("");
  const active = projectBase.slice(3);
  const refresh = () =>
    api("projects")
      .then(setList)
      .catch((e) => fail(e.message));
  useEffect(() => {
    refresh();
  }, []);
  function open(id) {
    location.assign(id ? `/p/${id}/` : "/");
  }
  async function create(e) {
    e.preventDefault();
    if (pending || !canSwitch()) return;
    wait(true);
    try {
      const { id } = await api("projects", "POST", { name });
      open(id);
    } catch (error) {
      fail(error.message);
      wait(false);
    }
  }
  if (!list) return null;
  const current = list.projects.find((p) => p.id === active);
  return (
    <div className="projects">
      <div className="project-row">
        <select
          aria-label="Project"
          title={current?.workspace || current?.name}
          value={active}
          disabled={pending}
          onFocus={refresh}
          onChange={(e) => {
            if (canSwitch()) open(e.target.value);
          }}
        >
          {list.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {list.projects.some(
                (other) => other.id !== p.id && other.name === p.name,
              )
                ? ` · ${p.id.slice(-6) || "Default"}`
                : ""}
            </option>
          ))}
        </select>
        <Button
          title="New project"
          icon={FolderPlus}
          active={creating}
          disabled={pending}
          onClick={() => show(!creating)}
        >
          New project
        </Button>
      </div>
      {creating && (
        <form onSubmit={create} className="new-project">
          <input
            autoFocus
            aria-label="Project name"
            placeholder="Project name (optional)"
            maxLength={80}
            value={name}
            disabled={pending}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => type(e.target.value)}
          />
          <small>
            New folder {list.root ? `in ${list.root}` : "on your computer"},
            empty OpenCode session and blank canvas. Your current project stays
            saved.
          </small>
          <button type="submit" className="active" disabled={pending}>
            {pending ? "Creating…" : "Create & open"}
          </button>
        </form>
      )}
    </div>
  );
}
export function ProjectMenu({
  project,
  sketch,
  go,
  online,
  fail,
  help,
  clients,
  access,
  update,
  canSwitch,
}) {
  const [settings, showSettings] = useState(false);
  const settingsButton = !sketch && (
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
  const revision = project?.revisions.find(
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
        {sketch ? "Blank canvas" : "Sketch in 3D"}
      </Button>
      {!sketch && settingsButton}
    </div>
  );
  const projects =
    access &&
    (access.device && !access.canProjects ? (
      <details className="updates new-project">
        <summary>New project</summary>
        <small>
          On your computer, enable Projects in Settings → Devices for{" "}
          {access.device.slice(0, 8)}.
        </small>
      </details>
    ) : (
      <Projects {...{ canSwitch, fail }} />
    ));
  return (
    <>
      {sketch &&
        (projects || (
          <strong className="settings-title">{project.project}</strong>
        ))}
      <header>
        {sketch && <strong className="settings-title">Canvas</strong>}
        {row}
        {!sketch && projects}
        {!sketch && settings && (
          <SettingsContent
            {...{ fail, clients, online, access, help, update }}
          />
        )}
      </header>
    </>
  );
}

export function SettingsSection({ projectMenu, connection, agent, ...props }) {
  return (
    <>
      <DrawerSection name="Project">{projectMenu}</DrawerSection>
      <DrawerSection name="Connection" title={agent || "Connection"}>
        <div className="connection-settings">
          {connection || "Checking connection…"}
        </div>
      </DrawerSection>
      <DrawerSection
        name="Settings"
        summary={props.update.available ? "Update available" : ""}
      >
        <SettingsContent {...props} />
      </DrawerSection>
    </>
  );
}

function FullscreenButton({ fail }) {
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const label = fullscreen ? "Exit full screen" : "Full screen";
  return (
    <Button
      icon={fullscreen ? Minimize : Maximize}
      title={label}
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
      {label}
    </Button>
  );
}

function SettingsContent({ fail, clients, online, access, help, update }) {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  return (
    <div id="project-settings" role="group" aria-label="Settings">
      <strong className="settings-title">Appearance</strong>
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
      {document.fullscreenEnabled && <FullscreenButton fail={fail} />}
      <strong className="settings-title">InkSpace</strong>
      {!projectBase && <Devices {...{ fail, clients, online, access }} />}
      <Button icon={Keyboard} title="Keyboard shortcuts" onClick={help}>
        Keyboard shortcuts
      </Button>
      <details className="updates" open={update.available || undefined}>
        <summary>
          {update.available ? "Update available" : "Updates & reload"}
        </summary>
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
      </details>
    </div>
  );
}
