import { snapshot } from "../../config/scene.js";

// Composite against a solid background and keep a fixed video resolution
// even if the mobile browser changes its toolbar height mid-recording.
export function recordCanvas(engine, fail) {
  const mimeType = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/mp4",
  ].find((type) => window.MediaRecorder?.isTypeSupported(type));
  if (!mimeType || !engine.canvas.captureStream)
    throw Error("Video recording is unavailable in this browser.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    1920 / Math.max(engine.canvas.width, engine.canvas.height),
  );
  canvas.width = 2 * Math.ceil((engine.canvas.width * scale) / 2);
  canvas.height = 2 * Math.ceil((engine.canvas.height * scale) / 2);
  const ctx = canvas.getContext("2d");
  const stream = canvas.captureStream(30);
  const chunks = [];
  let recorder,
    save = false,
    failed = false;
  const release = () => stream.getTracks().forEach((t) => t.stop());
  try {
    recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onerror = () => {
      failed = true;
      fail("Couldn't record the animation.");
    };
    recorder.onstop = () => {
      release();
      if (!save || failed) return;
      if (!chunks.length) return fail("No video frames recorded.");
      const url = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `InkSpace.${mimeType.includes("mp4") ? "mp4" : "webm"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    recorder.start();
  } catch (error) {
    release();
    throw error;
  }
  return {
    frame() {
      engine.render();
      ctx.fillStyle = snapshot.background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const fit = Math.min(
        canvas.width / engine.canvas.width,
        canvas.height / engine.canvas.height,
      );
      const w = engine.canvas.width * fit,
        h = engine.canvas.height * fit;
      ctx.drawImage(
        engine.canvas,
        (canvas.width - w) / 2,
        (canvas.height - h) / 2,
        w,
        h,
      );
    },
    stop(download = false) {
      save = download;
      if (recorder.state !== "inactive") recorder.stop();
    },
  };
}
