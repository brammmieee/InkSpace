import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
export function createAdapter(workspace) {
  async function call(route, body) {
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
          maxBuffer: 4 * 1024 * 1024,
        },
      );
      return stdout.trim() ? JSON.parse(stdout).data : undefined;
    } catch (e) {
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
