import type { IncomingMessage, ServerResponse } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { Manager } from "../manager.js";
import {
  getAppLogsTool,
  getAppTool,
  listAppsTool,
  requireApiToken,
  restartAppTool,
  startAppTool,
  stopAppTool,
} from "./tools.js";
import { readBody, parseJson } from "../http/body.js";

function textResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

export function createMcpServer(manager: Manager): McpServer {
  const server = new McpServer({ name: "self-hosted-app-manager", version: "1.0.0" });

  server.registerTool("list_apps", { description: "List managed apps and their status" }, async () =>
    textResult(await listAppsTool(manager)),
  );
  server.registerTool(
    "get_app",
    { description: "Get one app by id or name", inputSchema: { id: z.string() } },
    async ({ id }) => textResult(await getAppTool(manager, id)),
  );
  server.registerTool(
    "start_app",
    { description: "Start an app by id or name", inputSchema: { id: z.string() } },
    async ({ id }) => textResult(await startAppTool(manager, id)),
  );
  server.registerTool(
    "stop_app",
    { description: "Stop an app by id or name", inputSchema: { id: z.string() } },
    async ({ id }) => textResult(await stopAppTool(manager, id)),
  );
  server.registerTool(
    "restart_app",
    { description: "Restart an app by id or name", inputSchema: { id: z.string() } },
    async ({ id }) => textResult(await restartAppTool(manager, id)),
  );
  server.registerTool(
    "get_app_logs",
    { description: "Read recent logs for an app", inputSchema: { id: z.string() } },
    async ({ id }) => textResult(await getAppLogsTool(manager, id)),
  );

  return server;
}

export async function handleMcpHttp(manager: Manager, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requireApiToken(manager, req.headers.authorization)) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "API token required" }));
    return;
  }
  if (req.method === "GET") {
    res.writeHead(405, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }
  const bodyBuf = await readBody(req);
  const body = parseJson(bodyBuf);
  const server = createMcpServer(manager);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
}
