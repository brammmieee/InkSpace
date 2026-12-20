import React, { useEffect, useState } from "react";
import { ChevronsLeftRight, X } from "lucide-react";
import { loadModel } from "../scene/model.js";
import { dispose } from "../scene/geometry.js";
import { usePreview } from "../hooks/usePreview.js";

export function Compare({ engine, revisions, current, original, close, fail }) {
  const index = revisions.indexOf(current);
  const options = revisions.filter((r) => r !== current);
  const [id, choose] = useState(
    options.find((r) => r.id === original)?.id ??
      (revisions[index - 1] || options[0]).id,
  );
  const [split, move] = useState(50);
  const [loading, wait] = useState(true);
  usePreview(engine, close);
  useEffect(() => {
    let active = true,
      model;
    wait(true);
    loadModel(id)
      .then((loaded) => {
        model = loaded.model;
        if (!active || engine.dead) return model.traverse(dispose);
        for (const mesh of loaded.meshes)
          mesh.visible = !loaded.hidden.has(mesh.userData.info.id);
        model.visible = false;
        engine.scene.add(model);
        engine.comparison = model;
        engine.draw();
        wait(false);
      })
      .catch((error) => {
        if (active) {
          fail(error.message);
          close();
        }
      });
    return () => {
      active = false;
      engine.comparison = null;
      if (model && !engine.dead) {
        engine.scene.remove(model);
        model.traverse(dispose);
        engine.draw();
      }
    };
  }, [engine, id]);
  useEffect(() => {
    engine.split = split / 100;
    engine.draw();
  }, [engine, split]);
  function drag(e) {
    const box = engine.canvas.getBoundingClientRect();
    move(
      Math.round(
        Math.min(100, Math.max(0, (100 * (e.clientX - box.left)) / box.width)),
      ),
    );
  }
  const label = (r) => `R${revisions.indexOf(r) + 1} · ${r.name}`;
  return (
    <>
      {!loading && (
        <div className="compare-line" style={{ left: `${split}%` }}>
          <button
            role="slider"
            aria-label="Comparison divider"
            aria-valuenow={split}
            aria-valuemin={0}
            aria-valuemax={100}
            onPointerDown={(e) =>
              e.currentTarget.setPointerCapture(e.pointerId)
            }
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e);
            }}
            onDoubleClick={() => move(50)}
            onKeyDown={(e) => {
              const value = {
                ArrowLeft: Math.max(0, split - 5),
                ArrowRight: Math.min(100, split + 5),
                Home: 0,
                End: 100,
              }[e.key];
              if (value !== undefined) {
                e.preventDefault();
                move(value);
              }
            }}
          >
            <ChevronsLeftRight size={22} />
          </button>
        </div>
      )}
      <div className="dock compare-dock">
        <label>
          Left · Compare with
          <select
            aria-label="Compare with"
            value={id}
            onChange={(e) => choose(e.target.value)}
          >
            {options.map((r) => (
              <option key={r.id} value={r.id}>
                {label(r)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Right · Current<span title={label(current)}>{label(current)}</span>
        </label>
        <button title="Close comparison" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {loading && <div className="loading">Loading comparison…</div>}
    </>
  );
}
