import React, { useEffect, useState } from "react";
import { X, Smartphone } from "lucide-react";
import { api } from "../api.js";
import { clientId, standalone, installApp, installCheck } from "../pwa.js";
import { Button } from "./controls.jsx";
import { pairingPath, pairingMinutes } from "../../config/sharing.js";

export function Devices({ fail, clients, online, access }) {
  const [visible, show] = useState(false);
  const [codes, setCodes] = useState([]);
  const [index, select] = useState(0);
  const pair = codes[index];
  const [sharing, setSharing] = useState(null);
  const [pending, wait] = useState(false);
  const [instructions, setInstructions] = useState("");
  useEffect(() => {
    if (visible && location.hostname === "127.0.0.1")
      api(pairingPath)
        .then(setSharing)
        .catch((e) => fail(e.message));
  }, [visible, fail]);
  async function start(stop = false) {
    wait(true);
    try {
      const info = await api(pairingPath, stop ? "DELETE" : "POST");
      select(0);
      setCodes(info.codes || []);
      setSharing({ configured: true, running: !stop });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Button title="Devices" icon={Smartphone} onClick={() => show(true)}>
        {online ? `Devices · ${clients.length}` : "Offline"}
      </Button>
      {visible && (
        <div
          className="shade"
          onClick={() => {
            show(false);
            setCodes([]);
          }}
        >
          <article className="pair" onClick={(e) => e.stopPropagation()}>
            <h3>
              Connected sessions
              <div className="spacer" />
              <Button
                title="Close devices"
                icon={X}
                onClick={() => {
                  show(false);
                  setCodes([]);
                }}
              />
            </h3>
            {clients.map((client, i) => (
              <div className="device" key={i}>
                <span>
                  {client.platform}
                  {client.id === clientId ? " · This window" : ""}
                </span>
                <small>
                  {client.network === "local" ? "Computer" : "Paired"}
                </small>
                <strong>{client.pwa ? "PWA" : "Browser"}</strong>
              </div>
            ))}
            {access?.devices.length > 0 && (
              <fieldset className="build-access">
                <legend>Build access</legend>
                <p>
                  {access.linked
                    ? "Match the phone code. Build runs the linked agent with your permissions. Sessions also allows listing and using other conversations in this workspace."
                    : "Open the connection menu to link a session for Build."}
                </p>
                {access.devices.map(
                  ({ id, platform, build, sessions, chat, projects }) => (
                    <div key={id}>
                      <label>
                        {platform} · {id.slice(0, 8)}
                        <span className="spacer" />
                        <input
                          type="checkbox"
                          checked={build}
                          disabled={access.pending || !access.linked}
                          onChange={(event) =>
                            access.change(
                              id,
                              event.target.checked,
                              false,
                              false,
                              projects,
                            )
                          }
                        />
                        Build
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!projects}
                          disabled={access.pending}
                          onChange={(e) =>
                            access.change(
                              id,
                              !!build,
                              sessions,
                              chat,
                              e.target.checked,
                            )
                          }
                        />
                        Projects · create folders and sessions
                      </label>
                      {projects && (
                        <small>
                          Build and Chat also apply to this phone’s new projects
                          when enabled.
                        </small>
                      )}
                      {build && (
                        <label>
                          <input
                            type="checkbox"
                            checked={!!sessions}
                            disabled={access.pending}
                            onChange={(e) =>
                              access.change(
                                id,
                                true,
                                e.target.checked,
                                chat,
                                projects,
                              )
                            }
                          />
                          Sessions · {id.slice(0, 8)}
                        </label>
                      )}
                      {build && access.supportsChat && (
                        <label>
                          <input
                            type="checkbox"
                            checked={!!chat}
                            disabled={access.pending}
                            onChange={(e) =>
                              access.change(
                                id,
                                true,
                                sessions,
                                e.target.checked,
                                projects,
                              )
                            }
                          />
                          Chat · read messages and send prompts
                        </label>
                      )}
                    </div>
                  ),
                )}
              </fieldset>
            )}
            {!standalone() && (
              <Button
                title="Install InkSpace"
                onClick={async () => {
                  setInstructions("");
                  try {
                    if (!(await installApp())) {
                      setInstructions("Checking installation…");
                      setInstructions(await installCheck());
                    }
                  } catch (error) {
                    setInstructions(error.message);
                  }
                }}
              >
                Install InkSpace
              </Button>
            )}
            {instructions && <p role="status">{instructions}</p>}
            {sharing?.configured && (
              <div className="network">
                <Button
                  icon={Smartphone}
                  title="Pair device"
                  disabled={pending}
                  onClick={() => start()}
                >
                  {pair ? "New QR code" : "Pair device"}
                </Button>
                {sharing.running && (
                  <Button
                    title="Stop sharing"
                    disabled={pending}
                    onClick={() => start(true)}
                  >
                    Stop sharing
                  </Button>
                )}
              </div>
            )}
            {sharing && !sharing.configured && (
              <p>
                Set up a private address and HTTPS certificate on this computer
                to pair devices.
              </p>
            )}
            {pair && (
              <>
                <p>
                  Trust this computer’s certificate first. Scan within{" "}
                  {pairingMinutes} minutes to grant editing access.
                </p>
                <img src={pair.qr} alt="Single-use pairing code" />
                {codes.length > 1 ? (
                  <select
                    aria-label="Pairing address"
                    value={index}
                    onChange={(e) => select(Number(e.target.value))}
                  >
                    {codes.map(({ origin }, i) => (
                      <option key={origin} value={i}>
                        {origin}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p>{pair.origin}</p>
                )}
                <p>Sharing stays on until stopped or the service restarts.</p>
              </>
            )}
          </article>
        </div>
      )}
    </>
  );
}
