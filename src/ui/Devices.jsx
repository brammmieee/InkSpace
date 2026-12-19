import React, { useEffect, useState } from "react";
import { X, Smartphone } from "lucide-react";
import { api } from "../api.js";
import { clientId, standalone, installApp } from "../pwa.js";
import { Button } from "./controls.jsx";
import { pairingPath, pairingMinutes } from "../../config/sharing.js";

export function Devices({ fail, clients, online }) {
  const [visible, show] = useState(false);
  const [codes, setCodes] = useState([]);
  const [index, select] = useState(0);
  const pair = codes[index];
  const [sharing, setSharing] = useState(null);
  const [pending, wait] = useState(false);
  const [instructions, setInstructions] = useState(false);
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
            {!standalone() && (
              <Button
                title="Install InkSpace"
                onClick={async () => {
                  if (!(await installApp())) setInstructions(true);
                }}
              >
                Install InkSpace
              </Button>
            )}
            {instructions && (
              <p>
                Open the browser menu and choose Install app or Add to Home
                screen.
              </p>
            )}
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
