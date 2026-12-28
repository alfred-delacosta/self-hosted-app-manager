import { verifyToken } from "../auth/crypto.js";
import type { Manager } from "../manager.js";
import { appViews } from "../manager.js";

export async function listAppsTool(manager: Manager) {
  return appViews(manager);
}

export async function getAppTool(manager: Manager, id: string) {
  const apps = await appViews(manager);
  const app = apps.find((item) => item.id === id || item.name === id);
  if (!app) throw new Error(`Unknown app: ${id}`);
  return app;
}

function findApp(manager: Manager, id: string) {
  const app = manager.store.getApp(id) || manager.store.listApps().find((item) => item.name === id);
  if (!app) throw new Error(`Unknown app: ${id}`);
  return app;
}

export async function startAppTool(manager: Manager, id: string) {
  const app = findApp(manager, id);
  await manager.supervisor.start(app);
  manager.activity.append("mcp", "start", app.id, app.name);
  return getAppTool(manager, app.id);
}

export async function stopAppTool(manager: Manager, id: string) {
  const app = findApp(manager, id);
  await manager.supervisor.stop(app);
  manager.activity.append("mcp", "stop", app.id, app.name);
  return getAppTool(manager, app.id);
}

export async function restartAppTool(manager: Manager, id: string) {
  const app = findApp(manager, id);
  await manager.supervisor.restart(app);
  manager.activity.append("mcp", "restart", app.id, app.name);
  return getAppTool(manager, app.id);
}

export async function getAppLogsTool(manager: Manager, id: string) {
  const app = findApp(manager, id);
  return { id: app.id, name: app.name, logs: manager.supervisor.readLogs(app.id) };
}

export function requireApiToken(manager: Manager, header: string | undefined): boolean {
  const auth = manager.store.getAuth();
  if (!auth || !header) return false;
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return false;
  return verifyToken(token, auth.apiTokenHash);
}
