import path from "node:path";
import { fileURLToPath } from "node:url";
import { createManager } from "./manager.js";
import { createRequestHandler, listenHttp, listenHttps } from "./http/server.js";
import { ensureCertificates } from "./tls/certs.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function main(): Promise<void> {
  const manager = createManager(repoRoot);
  manager.supervisor.recover();
  const tls = ensureCertificates(manager.paths);
  const httpHandler = createRequestHandler(manager, { secure: false });
  const httpsHandler = createRequestHandler(manager, { secure: true });
  const httpServer = await listenHttp(manager, httpHandler);
  const httpsServer = await listenHttps(manager, httpsHandler, tls);
  manager.scheduler.start();
  const httpAddr = httpServer.address();
  const httpsAddr = httpsServer.address();
  const httpPort = typeof httpAddr === "object" && httpAddr ? httpAddr.port : manager.config.httpPort;
  const httpsPort = typeof httpsAddr === "object" && httpsAddr ? httpsAddr.port : manager.config.httpsPort;
  console.log(`HTTP fallback: http://${manager.config.host}:${httpPort}`);
  console.log(`HTTPS UI and MCP: https://${manager.config.host}:${httpsPort}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
