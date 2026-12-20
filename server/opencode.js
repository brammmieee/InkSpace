import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
// Only conversational text crosses into the viewer. Keep tool calls, files,
// reasoning, provider metadata and synthetic events out of the transcript.
export function chatMessages(rows) {
  return rows
    .flatMap((m) => {
      const text =
        m.type === "user"
          ? m.text
          : m.type === "assistant"
            ? m.content
                ?.filter((p) => p.type === "text" && typeof p.text === "string")
                .map((p) => p.text)
                .join("\n")
            : null;
      return typeof text === "string" && text.trim()
        ? [{ id: m.id, role: m.type, text: text.slice(0, 32000) }]
        : [];
    })
    .reverse();
}
export function createAdapter(workspace) {
  async function call(route, body, page = false) {
    const args = ["api", body === undefined ? "get" : "post", route];
    if (body && Object.keys(body).length)
      args.push("--data", JSON.stringify(body));
    try {
      const { stdout } = await run(
        process.env.INKSPACE_OPENCODE || "opencode",
        args,
        {
          cwd: workspace,
          timeout: route.endsWith("/wait") ? 3600000 : 20000,
          maxBuffer: route.includes("/message?limit=1&")
            ? 32 * 1024 * 1024
            : 4 * 1024 * 1024,
        },
      );
      const result = stdout.trim() ? JSON.parse(stdout) : undefined;
      return page ? result : result?.data;
    } catch (e) {
      if (e.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER")
        throw Object.assign(Error("Session response too large."), {
          code: e.code,
        });
      throw Error(
        e.code === "ENOENT"
          ? "Check the OpenCode v2 executable and workspace."
          : "OpenCode request failed. Check the session in OpenCode.",
      );
    }
  }
  const valid = (s) =>
    s &&
    /^ses_[a-zA-Z0-9_-]+$/.test(s.id) &&
    !s.parentID &&
    !s.time?.archived &&
    s.location?.directory === workspace;
  function summary(s) {
    if (!valid(s))
      throw Error("Choose an unarchived session in this workspace.");
    return { id: s.id, title: s.title || "Untitled" };
  }
  async function lookup(id) {
    if (!/^ses_[a-zA-Z0-9_-]+$/.test(id)) throw Error("Invalid session.");
    const s = summary(await call("/api/session/" + id));
    if (s.id !== id) throw Error("Session changed.");
    return s;
  }
  return {
    name: "OpenCode",
    async messages(id, cursor) {
      await lookup(id);
      const query = cursor
        ? `cursor=${encodeURIComponent(cursor)}`
        : "order=desc";
      for (const limit of [40, 10, 2, 1]) {
        try {
          const result = await call(
            `/api/session/${id}/message?limit=${limit}&${query}`,
            undefined,
            true,
          );
          return {
            messages: chatMessages(result.data),
            older: result.data.length ? result.cursor?.next : null,
          };
        } catch (error) {
          if (error.code !== "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" || limit === 1)
            throw error;
        }
      }
    },
    async prompt(id, text, delivery) {
      await lookup(id);
      await call(`/api/session/${id}/prompt`, { text, delivery });
    },
    async list() {
      const rows = await call(
        `/api/session?directory=${encodeURIComponent(workspace)}&limit=100`,
      );
      return rows.filter(valid).map(summary);
    },
    async connect(id, title) {
      return id === "new"
        ? summary(
            await call("/api/session", {
              title,
              location: { directory: workspace },
            }),
          )
        : lookup(id);
    },
    async build(id, { text }) {
      await lookup(id);
      if ((await call("/api/session/active"))[id])
        throw Error("Session busy. Wait or choose another session.");
      await call(`/api/session/${id}/prompt`, { text, delivery: "queue" });
      return {
        done: call(`/api/experimental/session/${id}/wait`, {}),
        stop: () => call(`/api/session/${id}/interrupt`, {}),
      };
    },
  };
}
