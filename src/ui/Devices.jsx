import React, { useEffect, useState } from "react";
import { X, Smartphone } from "lucide-react";
import { api } from "../api.js";
import { clientId, standalone, installApp } from "../pwa.js";
import { Button } from "./controls.jsx";
import { transports, pairingMinutes } from "../../config/sharing.js";

export function Devices({ fail, clients, online }) {
  const [visible, show] = useState(false);
  const [pair, setPair] = useState(null);
  const [networks, setNetworks] = useState({});
  const [instructions, setInstructions] = useState(false);
  useEffect(() => {
    if (visible && location.hostname === "127.0.0.1")
      for (const path of Object.keys(transports))
        api(path)
          .then(({ running }) => {
            if (running !== null)
              setNetworks((old) => ({ ...old, [path]: running }));
          })
          .catch((e) => fail(e.message));
  }, [visible, fail]);
  async function start(path, stop = false) {
    try {
      const info = await api(path, stop ? "DELETE" : "POST");
      setPair(stop ? null : { ...info, path });
      setNetworks((old) => ({ ...old, [path]: !stop }));
    } catch (e) {
      fail(e.message);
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
            setPair(null);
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
                  setPair(null);
                }}
              />
            </h3>
            {clients.map((client, i) => (
              <div className="device" key={i}>
                <span>
                  {client.platform}
                  {client.id === clientId ? " · This window" : ""}
                </span>
                <small>{transports[client.network]?.label ?? "Laptop"}</small>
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
            {Object.keys(transports).map((path) => {
              if (!(path in networks)) return null;
              const label = transports[path].label;
              return (
                <div key={path} className="network">
                  <Button
                    icon={Smartphone}
                    title={`Pair via ${label}`}
                    onClick={() => start(path)}
                  >
                    Pair via {label}
                  </Button>
                  {networks[path] && (
                    <Button
                      title={`Stop ${label}`}
                      onClick={() => start(path, true)}
                    >
                      Stop {label}
                    </Button>
                  )}
                </div>
              );
            })}
            {pair && (
              <>
                <p>
                  Install the trusted {transports[pair.path].label} certificate
                  first. Scan within {pairingMinutes} minutes to grant editing
                  access.
                </p>
                <img src={pair.qr} alt="Single-use pairing code" />
                <p>
                  {pair.origin} · Sharing stays on until stopped or the service
                  restarts.
                </p>
              </>
            )}
          </article>
        </div>
      )}
    </>
  );
}
