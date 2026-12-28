import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadRuntimeConfig } from "./config/env.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function api(pathname: string, init?: RequestInit): Promise<unknown> {
  const config = loadRuntimeConfig(repoRoot);
  const token = process.env.MCP_TOKEN || "";
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    ...(init?.headers || {}),
  };
  const httpUrl = `http://127.0.0.1:${config.httpPort}${pathname}`;
  const httpsUrl = `https://127.0.0.1:${config.httpsPort}${pathname}`;
  try {
    const response = await fetch(httpUrl, { ...init, headers });
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  } catch {
    const response = await fetch(httpsUrl, { ...init, headers });
    if (!response.ok) throw new Error(await response.text());
    return response.json();
  }
}

function textResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

async function main(): Promise<void> {
  const server = new McpServer({ name: "self-hosted-app-manager-stdio", version: "1.0.0" });
  server.registerTool("list_apps", { description: "List managed apps and their status" }, async () =>
    textResult(await api("/api/mcp/list")),
  );
  server.registerTool("get_app", { description: "Get one app by id or name", inputSchema: { id: z.string() } }, async ({ id }) =>
    textResult(await api(`/api/mcp/get?id=${encodeURIComponent(id)}`)),
  );
  server.registerTool("start_app", { description: "Start an app by id or name", inputSchema: { id: z.string() } }, async ({ id }) =>
    textResult(await api("/api/mcp/start", { method: "POST", body: JSON.stringify({ id }) })),
  );
  server.registerTool("stop_app", { description: "Stop an app by id or name", inputSchema: { id: z.string() } }, async ({ id }) =>
    textResult(await api("/api/mcp/stop", { method: "POST", body: JSON.stringify({ id }) })),
  );
  server.registerTool("restart_app", { description: "Restart an app by id or name", inputSchema: { id: z.string() } }, async ({ id }) =>
    textResult(await api("/api/mcp/restart", { method: "POST", body: JSON.stringify({ id }) })),
  );
  server.registerTool("get_app_logs", { description: "Read recent logs for an app", inputSchema: { id: z.string() } }, async ({ id }) =>
    textResult(await api(`/api/mcp/logs?id=${encodeURIComponent(id)}`)),
  );
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
