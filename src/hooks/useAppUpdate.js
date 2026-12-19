import { useEffect, useRef, useState } from "react";
import { standalone } from "../pwa.js";

const version = (doc) => doc.querySelector('meta[name="inkspace-ui"]')?.content;
const current = version(document);

export function useAppUpdate(busy, hasDraft, fail) {
  const [available, setAvailable] = useState(false);
  const [status, setStatus] = useState("");
  const checking = useRef(false);

  async function check(manual = false) {
    if (checking.current) return;
    checking.current = true;
    if (manual) setStatus("Checking…");
    try {
      const response = await fetch("/index.html", {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Error();
      const next = version(
        new DOMParser().parseFromString(await response.text(), "text/html"),
      );
      if (!next || !current) throw Error();
      setAvailable(next !== current);
      if (manual || next !== current)
        setStatus(next === current ? "Up to date" : "");
    } catch {
      if (manual) setStatus("Can't check. Reconnect to your computer.");
    } finally {
      checking.current = false;
    }
  }

  useEffect(() => {
    if (!current) return;
    const resume = () => {
      if (!document.hidden) check();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    const timer = standalone() && setInterval(resume, 60000);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
      if (timer) clearInterval(timer);
    };
  }, []);

  function apply() {
    if (busy.current || busy.failed)
      return fail("Save the sketch before updating.");
    if (
      hasDraft &&
      !window.confirm(
        "Reload InkSpace and discard your unsent Build instruction?",
      )
    )
      return;
    location.reload();
  }
  return {
    available,
    status,
    reload: apply,
    action: available ? apply : () => check(true),
  };
}
