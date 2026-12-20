import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RefreshCw, Send } from "lucide-react";
import { api } from "../api.js";
import { ChatMarkdown } from "./ChatMarkdown.jsx";

function merge(first, second) {
  return [...new Map([...first, ...second].map((m) => [m.id, m])).values()];
}

export default function Chat({
  link,
  agent,
  draft,
  setDraft,
  pending,
  refresh,
  send,
}) {
  const [messages, setMessages] = useState(null);
  const [error, setError] = useState("");
  const [reload, retry] = useState(0);
  const log = useRef();
  const follow = useRef(true);
  const [older, setOlder] = useState();
  const [loading, setLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const anchor = useRef();
  const generation = useRef(0);
  const route = `build/chat?id=${encodeURIComponent(link.id)}`;
  async function loadOlder() {
    if (!older || loading) return;
    const request = generation.current;
    setLoading(true);
    setHistoryError("");
    try {
      const result = await api(`${route}&cursor=${encodeURIComponent(older)}`);
      if (request !== generation.current || !log.current) return;
      const el = log.current;
      anchor.current = el.scrollHeight - el.scrollTop;
      follow.current = false;
      setOlder(result.older === older ? null : result.older || null);
      setMessages((rows) => merge(result.messages, rows || []));
    } catch (err) {
      setHistoryError(err.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    log.current.closest(".drawer-section").scrollIntoView({ block: "start" });
  }, []);
  useEffect(() => {
    let disposed = false,
      timer;
    async function read() {
      if (!document.hidden) {
        try {
          const result = await api(route);
          if (disposed) return;
          setOlder((value) =>
            value === undefined ? result.older || null : value,
          );
          setMessages((rows) => merge(rows || [], result.messages));
          setError("");
        } catch (err) {
          if (disposed) return;
          generation.current++;
          setOlder(undefined);
          setMessages(null);
          setError(err.message);
          return;
        }
      }
      timer = setTimeout(read, 5000);
    }
    read();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [route, refresh, reload]);
  useLayoutEffect(() => {
    if (anchor.current != null) {
      log.current.scrollTop = log.current.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (follow.current && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);
  return (
    <div className="chat-panel">
      <div className="row">
        <strong>
          {agent} · {link.title} · {link.id.slice(-6)}
        </strong>
        <button title="Refresh chat" onClick={() => retry((n) => n + 1)}>
          <RefreshCw size={14} />
        </button>
      </div>
      <div
        className="chat-log"
        ref={log}
        role="log"
        aria-label="Conversation"
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 30;
          if (el.scrollTop < 50 && !follow.current && !historyError)
            loadOlder();
        }}
      >
        {older && (
          <button disabled={loading} onClick={loadOlder}>
            {loading ? "Loading…" : "Load older messages"}
          </button>
        )}
        {historyError && <small>{historyError}</small>}
        {error ||
          (messages === null
            ? "Loading messages…"
            : !messages.length
              ? "No recent text messages."
              : messages.map((m) => (
                  <div key={m.id}>
                    <strong>{m.role === "user" ? "You" : agent}</strong>
                    <ChatMarkdown text={m.text} />
                  </div>
                )))}
      </div>
      <textarea
        aria-label="Chat prompt"
        rows={3}
        placeholder={`Message ${agent}…`}
        value={draft}
        maxLength={4000}
        disabled={pending}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (
            e.key === "Enter" &&
            (e.ctrlKey || e.metaKey) &&
            !e.repeat &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            send("steer");
          }
        }}
      />
      <small>Send now steers active work. Queue waits until it finishes.</small>
      <div className="row">
        <button
          disabled={pending || !draft.trim()}
          onClick={() => send("queue")}
        >
          Queue
        </button>
        <button
          className="active"
          disabled={pending || !draft.trim()}
          onClick={() => send("steer")}
        >
          <Send size={14} />
          Send now
        </button>
      </div>
    </div>
  );
}
