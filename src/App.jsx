import { codes } from "./shortcuts.js";
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { api, projectBase } from "./api.js";
import { clientId, standalone } from "./pwa.js";
import { Button } from "./ui/controls.jsx";
import { Help } from "./ui/Help.jsx";
import { ProjectMenu, SettingsSection } from "./ui/ProjectMenu.jsx";
import { Workspace } from "./Workspace.jsx";
import { useBuild } from "./ui/Build.jsx";
import { useAppUpdate } from "./hooks/useAppUpdate.js";

export function App() {
  useEffect(() => {
    // Android Chrome can restore its controls after fullscreenchange without
    // resizing the layout viewport. Follow the visible area, except during zoom.
    const vp = window.visualViewport;
    if (!vp) return;
    const style = document.documentElement.style;
    let frame;
    const sync = () => {
      if (vp.scale === 1 && vp.height > 0)
        style.setProperty("--visible-height", `${vp.height}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(sync);
    };
    sync();
    vp.addEventListener("resize", schedule);
    window.addEventListener("resize", schedule);
    document.addEventListener("fullscreenchange", schedule);
    return () => {
      cancelAnimationFrame(frame);
      vp.removeEventListener("resize", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("fullscreenchange", schedule);
      style.removeProperty("--visible-height");
    };
  }, []);
  const [clients, setClients] = useState([]);
  const [project, setProject] = useState(null),
    [sketch, setSketch] = useState(null),
    [proposals, setProposals] = useState([]);
  const [side, toggle] = useState(true),
    [online, connect] = useState(false),
    [error, fail] = useState(""),
    [help, showHelp] = useState(false);
  const view = useRef(null),
    busy = useRef(0),
    current = useRef(),
    request = useRef(0);
  async function go(id, reset = false) {
    if (busy.failed)
      return fail(
        "This sketch has unsaved changes. Save an image before reloading.",
      );
    if (busy.current) return fail("Wait for the current sketch to save.");
    const token = ++request.current;
    try {
      const p = await api("project");
      const sid = id || p.active;
      const s = sid ? await api("sketch/" + sid) : null;
      if (token !== request.current) return;
      if (reset) view.current = null;
      current.current = sid;
      busy.version = s?.version;
      setProject(p);
      setSketch(s);
      setProposals(s?.proposals || []);
      if (sid) history.replaceState(null, "", "#" + sid);
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    go(location.hash.slice(1));
    const sidebar = (e) => {
      if (
        [codes.sidebarAlt, codes.sidebar].includes(e.code) &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      )
        toggle((v) => !v);
    };
    window.addEventListener("keydown", sidebar);
    const events = new EventSource(
      `${projectBase}/events?id=${clientId}&mode=${standalone() ? "standalone" : "browser"}`,
    );
    events.addEventListener("presence", (e) => setClients(JSON.parse(e.data)));
    events.onmessage = async () => {
      connect(true);
      try {
        const p = await api("project");
        setProject(p);
        const id = current.current;
        if (id) {
          const s = await api("updates/" + id);
          if (id !== current.current) return;
          setProposals((old) =>
            JSON.stringify(old) === JSON.stringify(s.proposals)
              ? old
              : s.proposals,
          );
          if (!busy.current && !busy.failed && s.version > busy.version) {
            const latest = await api("sketch/" + id);
            if (
              id === current.current &&
              !busy.current &&
              latest.version > busy.version
            ) {
              busy.version = latest.version;
              setSketch(latest);
            }
          }
        }
      } catch (error) {
        connect(false);
        if (projectBase && error.status === 403) location.replace("/");
      }
    };
    events.onerror = () => {
      connect(false);
      setClients([]);
    };
    const leave = (e) => {
      if (busy.current || busy.failed) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      events.close();
      window.removeEventListener("keydown", sidebar);
      window.removeEventListener("beforeunload", leave);
    };
  }, []);
  const build = useBuild({ sketch, project, busy, go, fail });
  const update = useAppUpdate(busy, build.hasDraft, fail);
  function canSwitch() {
    if (busy.current || busy.failed) {
      fail("Save the current sketch before changing projects.");
      return false;
    }
    return (
      !build.hasDraft ||
      window.confirm(
        "Discard your unsent Chat or Build draft and switch projects?",
      )
    );
  }
  return (
    <div className="app">
      {project && !sketch && (
        <ProjectMenu
          access={build.access}
          {...{
            project,
            sketch,
            go,
            online,
            fail,
            clients,
            update,
            canSwitch,
          }}
          help={() => showHelp(true)}
        />
      )}
      {sketch ? (
        <Workspace
          key={sketch.id}
          {...{
            build,
            online,
            sketch,
            project,
            go,
            side,
            view,
            fail,
            proposals,
            busy,
          }}
          updateAvailable={update.available}
          activate={() =>
            api("active/" + sketch.id, "POST").catch((e) => fail(e.message))
          }
          settings={
            <SettingsSection
              projectMenu={
                <ProjectMenu
                  access={build.access}
                  go={go}
                  {...{ project, sketch, fail, canSwitch, update }}
                />
              }
              connection={build.connection}
              agent={build.agent}
              access={build.access}
              {...{ online, fail, clients, update }}
              help={() => showHelp(true)}
            />
          }
        />
      ) : (
        <div className="loading">
          {project
            ? "Start a 3D sketch or import a GLB or URDF assembly."
            : "Opening workspace…"}
        </div>
      )}
      {build.dialog}
      {error && (
        <div className="error">
          {error}
          <Button title="Dismiss error" icon={X} onClick={() => fail("")} />
        </div>
      )}
      {help && <Help close={() => showHelp(false)} />}
    </div>
  );
}
