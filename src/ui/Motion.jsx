import React, { useEffect, useRef, useState, useMemo } from "react";
import { Play, Pause, X, Download } from "lucide-react";
import { usePreview } from "../hooks/usePreview.js";
import { recordCanvas } from "../scene/recording.js";
import { Vector3 } from "three";

export function Motion({ engine, close, exporting, fail }) {
  usePreview(engine, close);
  const motions = useMemo(() => {
    if (!exporting) return engine.motions;
    return [
      ...(engine.motions || []),
      {
        name: "360° orbit",
        min: 0,
        max: 360,
        unit: "°",
        start() {
          const camera = engine.camera;
          const eye = camera.position.clone();
          const target = engine.controls.target.clone();
          const axis = new Vector3(0, 1, 0);
          return {
            seek(angle) {
              camera.position
                .copy(eye)
                .sub(target)
                .applyAxisAngle(axis, (angle * Math.PI) / 180)
                .add(target);
              camera.lookAt(target);
            },
            reset() {
              camera.position.copy(eye);
              camera.lookAt(target);
              engine.draw();
            },
          };
        },
      },
    ];
  }, [engine, exporting]);
  const [index, select] = useState(0);
  const [value, set] = useState(0);
  const [playing, play] = useState(false);
  const motion = motions[index];
  const recording = useRef();
  const [saving, setSaving] = useState(false);
  const pose = useRef();
  const current = useRef(0);
  function seek(v) {
    current.current = v;
    set(v);
    pose.current.seek(v);
    if (recording.current) recording.current.frame();
    else engine.draw();
  }
  useEffect(() => {
    const enabled = engine.controls.enabled;
    if (exporting) engine.controls.enabled = false;
    return () => {
      engine.controls.enabled = enabled;
      recording.current?.stop();
      recording.current = null;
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
    const duration =
      unit === "s" ? max : max === 360 && motion.name === "360° orbit" ? 6 : 3;
    const start = current.current >= max ? min : current.current;
    const time = performance.now();
    let frame;
    function tick(now) {
      const v = Math.min(
        max,
        start + ((max - min) * Math.max(0, now - time)) / (1000 * duration),
      );
      seek(v);
      if (v >= max) {
        play(false);
        if (recording.current) {
          recording.current.stop(true);
          recording.current = null;
          setSaving(false);
        }
      } else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [motion, playing]);
  return (
    <div className="motion dock" role="group" aria-label="Assembly motion">
      <select
        disabled={saving}
        aria-label="Motion"
        value={index}
        onChange={(e) => {
          play(false);
          select(Number(e.target.value));
        }}
      >
        {motions.map((m, i) => (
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
        disabled={saving}
        title={playing ? "Pause motion" : "Play motion"}
        onClick={() => play(!playing)}
      >
        {playing ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <input
        disabled={saving}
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
      {exporting && (
        <button
          className="active save-animation"
          disabled={playing}
          onClick={() => {
            try {
              recording.current = recordCanvas(engine, fail);
              seek(motion.min);
              setSaving(true);
              play(true);
            } catch (error) {
              recording.current?.stop();
              recording.current = null;
              fail(error.message);
            }
          }}
        >
          <Download size={16} />
          {saving ? "Recording…" : "Download animation"}
        </button>
      )}
    </div>
  );
}
