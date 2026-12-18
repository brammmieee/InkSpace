#!/usr/bin/env node
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    stdio: { type: "boolean" },
    dir: { type: "string" },
    port: { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(
    "inkspace [--stdio] [--dir project-folder] [--port 4317]\nStarts the local viewer and HTTP MCP. --stdio also connects an MCP client on stdin/stdout.",
  );
  process.exit(0);
}
process.env.MARKUP_DIR = resolve(
  values.dir ||
    process.env.MARKUP_DIR ||
    join(homedir(), ".inkspace", "projects", "default"),
);
if (values.port) process.env.PORT = values.port;
const { presence, listener } = await import("../server.js");
if (values.stdio) {
  const { StdioServerTransport } =
    await import("@modelcontextprotocol/sdk/server/stdio.js");
  const { tools } = await import("../mcp.js");
  const server = tools(presence.notify);
  server.onclose = () => {
    listener.close();
    listener.closeAllConnections();
    process.exit(0);
  };
  await server.connect(new StdioServerTransport());
}
