import React, { useEffect, useRef, useState } from "react";
import { Play, Pause, X } from "lucide-react";

export function Motion({ engine, close }) {
  const [index, select] = useState(0);
  const [value, set] = useState(0);
  const [playing, play] = useState(false);
  const motion = engine.motions[index];
  const pose = useRef();
  const current = useRef(0);
  function seek(v) {
    current.current = v;
    set(v);
    pose.current.seek(v);
    engine.draw();
  }
  useEffect(() => {
    engine.previewing = true;
    const grid = engine.drawingPlane.grid;
    const visible = grid?.visible;
    if (grid) grid.visible = false;
    engine.ink.visible = false;
    engine.overlay.hidden = true;
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      engine.previewing = false;
      engine.overlay.hidden = false;
      engine.ink.visible = true;
      if (grid) grid.visible = visible;
      engine.draw();
    };
  }, [engine]);
  useEffect(() => {
    pose.current = motion.start();
    seek(0);
    return () => pose.current.reset();
  }, [motion]);
  useEffect(() => {
    if (!playing) return;
    const { min, max, unit } = motion;
    const duration = unit === "s" ? max : 3;
    const start = current.current >= max ? min : current.current;
    const time = performance.now();
    let frame;
    function tick(now) {
      const v = Math.min(
        max,
        start + ((max - min) * Math.max(0, now - time)) / (1000 * duration),
      );
      seek(v);
      if (v >= max) play(false);
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [motion, playing]);
  return (
    <div className="motion dock" role="group" aria-label="Assembly motion">
      <select
        aria-label="Motion"
        value={index}
        onChange={(e) => {
          play(false);
          select(Number(e.target.value));
        }}
      >
        {engine.motions.map((m, i) => (
          <option key={i} value={i}>
            {m.name}
          </option>
        ))}
      </select>
      <output>
        {Number(value.toFixed(2))} {motion.unit}
      </output>
      <button title="Exit motion and restore model" onClick={close}>
        <X size={17} />
      </button>
      <button
        title={playing ? "Pause motion" : "Play motion"}
        onClick={() => play(!playing)}
      >
        {playing ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <input
        type="range"
        aria-label="Motion position"
        min={motion.min}
        max={motion.max}
        step="any"
        value={value}
        onChange={(e) => {
          play(false);
          seek(e.target.valueAsNumber);
        }}
      />
    </div>
  );
}
