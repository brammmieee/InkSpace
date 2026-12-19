import React, { useEffect, useRef, useState } from "react";
import { Lock, Sparkles, X } from "lucide-react";
import { api } from "../api.js";
import { DrawerSection } from "./controls.jsx";

// Keep the draft and shortcut alive while the drawer is closed or a preview loads.
export function useBuild({ sketch, project, busy, go, fail }) {
  const [status, set] = useState(null),
    [quick, showQuick] = useState(false),
    [picker, pick] = useState(null),
    [open, expand] = useState(false);
  const [instruction, type] = useState(""),
    [engine, choose] = useState("Sculta"),
    [pending, wait] = useState(false);
  const seen = useRef(),
    generation = useRef(0);
  const { job, link, agent, local, remote } = status || {};
  useEffect(() => {
    showQuick(false);
  }, [sketch?.id]);
  useEffect(() => {
    const n = ++generation.current;
    if (!project) return;
    api("build")
      .then((data) => {
        if (generation.current === n) set(data);
      })
      .catch((e) => fail(e.message));
  }, [project]);
  useEffect(() => {
    if (!sketch || job?.state !== "ready" || seen.current === job.id) return;
    seen.current = job.id;
    if (
      sketch.id === job.source &&
      !busy.current &&
      !busy.failed &&
      busy.version === job.version
    )
      go(job.result);
  }, [job, sketch]);
  async function run(fn) {
    if (pending) return;
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  async function post(route, data) {
    const response = await api("build/" + route, "POST", data);
    generation.current++;
    set(response);
  }
  function settings() {
    if (!local && !status.canSwitch)
      return fail("Enable Sessions in Settings → Devices on the workstation.");
    run(async () =>
      pick({ ...(await api("build/sessions")), id: link?.id || "new" }),
    );
  }
  function start() {
    if (!link) return settings();
    if (busy.current || busy.failed)
      return fail("Wait for the sketch to save.");
    run(async () => {
      await post("start", {
        id: link.id,
        sketch: sketch.id,
        version: busy.version,
        instruction,
        engine,
      });
      showQuick(false);
      expand(false);
    });
  }
  function decide(action) {
    if (busy.current || busy.failed)
      return fail("Wait for the sketch to save.");
    run(async () => {
      await post("decision", { id: job.id, action });
      if (action === "accept" || action === "reject") {
        type("");
        const target = action === "accept" ? job.result : job.source;
        if (sketch.id !== target) await go(target);
      }
    });
  }
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") {
        if (!picker) showQuick(false);
        pick(null);
        expand(false);
      }
      if (
        e.key !== "Enter" ||
        !(e.ctrlKey || e.metaKey) ||
        e.repeat ||
        !sketch ||
        job ||
        picker ||
        pending ||
        (!local && !remote) ||
        document.querySelector(".shade:not(.quick-build),.motion")
      )
        return;
      if (
        e.target.closest("input,textarea,select") &&
        !e.target.closest(".build")
      )
        return;
      e.preventDefault();
      start();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!status) return {};
  const access = local
    ? {
        devices: status.devices || [],
        linked: !!link,
        pending,
        change: (id, enabled, sessions) =>
          run(() =>
            post("device", {
              id,
              enabled,
              sessions,
              session: link?.id ?? null,
            }),
          ),
      }
    : null;
  if (!sketch) return { access };
  const locked = !local && !remote;
  const label = link
    ? `${agent} · ${link.title} · ${link.id.slice(-6)}`
    : `Connect ${agent}`;
  const dialog = picker && (local || status.canSwitch) && (
    <div className="shade">
      <article
        className="agent-picker"
        role="dialog"
        aria-label="Connect agent"
      >
        <h3>
          {agent} session <span className="spacer" />
          <button title="Close session picker" onClick={() => pick(null)}>
            <X size={16} />
          </button>
        </h3>
        <small>{picker.workspace}</small>
        <select
          aria-label="Agent session"
          value={picker.id}
          onChange={(e) => pick({ ...picker, id: e.target.value })}
        >
          {local && <option value="new">New dedicated session</option>}
          {link && !picker.sessions.some((s) => s.id === link.id) && (
            <option value={link.id}>{label}</option>
          )}
          {picker.sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} · {s.id.slice(-6)}
            </option>
          ))}
        </select>
        <p>
          Build sends your request to this session with access to the saved
          sketch, views and model. The agent can run tools with your
          permissions.
        </p>
        <footer>
          {local && link && (
            <button
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await post("link", { id: null });
                  pick(null);
                })
              }
            >
              Disconnect
            </button>
          )}
          <button
            className="active"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await post(local ? "link" : "choose", { id: picker.id });
                pick(null);
                expand(true);
              })
            }
          >
            Connect
          </button>
        </footer>
      </article>
    </div>
  );
  const controls = (
    <div className="build" role="group" aria-label="Build" aria-live="polite">
      {locked ? (
        <>
          <span>Device {status.device?.slice(0, 8)}</span>
          {!quick && (
            <button aria-expanded={open} onClick={() => expand(!open)}>
              <Lock size={14} /> Build
            </button>
          )}
          {(open || quick) && (
            <small>
              On your computer, open Settings → Devices and enable Build for the
              matching code. Then tap Build here to send.
            </small>
          )}
        </>
      ) : job?.state === "running" ? (
        <>
          <span title={job.sessionTitle}>Building · {job.sessionTitle}</span>
          {job.canStop && (
            <button
              disabled={pending}
              title="Interrupt the linked session"
              onClick={() => decide("stop")}
            >
              Stop
            </button>
          )}
        </>
      ) : job?.state === "ready" ? (
        <>
          <button
            onClick={() =>
              go(sketch.id === job.result ? job.source : job.result)
            }
          >
            {sketch.id === job.result ? "Compare" : "Preview"}
          </button>
          <button
            disabled={pending}
            className="active"
            onClick={() => decide("accept")}
          >
            Accept
          </button>
          <button disabled={pending} onClick={() => decide("reject")}>
            Reject
          </button>
        </>
      ) : job ? (
        <>
          <span>Check {agent} · No usable GLB</span>
          <button onClick={() => decide("dismiss")}>Dismiss</button>
        </>
      ) : (
        <>
          {(open || remote || quick) && (
            <div className="build-options">
              <button
                disabled={(!local && !status.canSwitch) || pending}
                title={label}
                onClick={settings}
              >
                <span>{label}</span>
              </button>
              <select
                aria-label="Modeling tool"
                value={engine}
                onChange={(e) => choose(e.target.value)}
              >
                <option>Sculta</option>
                <option>Blender</option>
                <option>SolidCraft</option>
                <option value="the best available modeling tool">Auto</option>
              </select>
              {local && !quick && (
                <button title="Collapse" onClick={() => expand(false)}>
                  <X size={14} />
                </button>
              )}
            </div>
          )}
          {link && (
            <input
              autoFocus={quick}
              aria-label="Build instructions"
              maxLength={2000}
              value={instruction}
              placeholder={quick || open || remote ? "Describe what to build…" : label}
              title={label}
              onFocus={() => !quick && expand(true)}
              onChange={(e) => type(e.target.value)}
            />
          )}
          <button
            className="active"
            disabled={pending}
            onClick={start}
            title={link ? `Build with ${label} · Ctrl + Enter` : label}
          >
            <Sparkles size={15} />
            {link ? "Build" : label}
          </button>
        </>
      )}
    </div>
  );
  return {
    access,
    show: () => showQuick(true),
    controls: !quick && (
      <DrawerSection
        name="Build"
        icon={Sparkles}
        summary={
          locked
            ? "Locked"
            : job?.state ||
              (link
                ? engine === "the best available modeling tool"
                  ? "Auto"
                  : engine
                : agent)
        }
      >
        {controls}
      </DrawerSection>
    ),
    dialog:
      dialog ||
      (quick && (
        <div
          className="shade quick-build"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) showQuick(false);
          }}
        >
          <article role="dialog" aria-modal="true" aria-label="Quick Build">
            <h3>
              <Sparkles size={16} /> Build <span className="spacer" />
              <button title="Close Build" onClick={() => showQuick(false)}>
                <X size={17} />
              </button>
            </h3>
            {controls}
          </article>
        </div>
      )),
    state: job?.state,
    hasDraft: !!instruction && !job,
  };
}
