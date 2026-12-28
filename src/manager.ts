import type { IncomingMessage } from "node:http";
import { ensureDataDirs, getDataPaths, type DataPaths } from "./config/paths.js";
import { loadRuntimeConfig } from "./config/env.js";
import { AppStore } from "./store/store.js";
import { SessionService } from "./auth/session.js";
import { ActivityLog } from "./activity/log.js";
import { ProcessSupervisor } from "./process/supervisor.js";
import { Scheduler, ensureAppOn } from "./scheduler/scheduler.js";
import { LoginRateLimiter } from "./auth/rate-limit.js";
import { evaluateHealth } from "./health/check.js";
import type { AppView, ManagedApp, RuntimeConfig } from "./types.js";
import { lanAddresses } from "./process/platform.js";
import { detectSiteUrl, resolveSiteUrl } from "./site/url.js";

export interface Manager {
  config: RuntimeConfig;
  paths: DataPaths;
  store: AppStore;
  sessions: SessionService;
  activity: ActivityLog;
  supervisor: ProcessSupervisor;
  scheduler: Scheduler;
  limiter: LoginRateLimiter;
}

export function createManager(repoRoot: string): Manager {
  const config = loadRuntimeConfig(repoRoot);
  const paths = getDataPaths(config.dataDir);
  ensureDataDirs(paths);
  const store = new AppStore(paths);
  const sessions = new SessionService(store);
  const activity = new ActivityLog(paths.activityFile);
  const supervisor = new ProcessSupervisor(store, paths.logsDir);
  const scheduler = new Scheduler(store, supervisor, activity, (app, actor) =>
    ensureAppOn(app, supervisor, activity, actor),
  );
  return {
    config,
    paths,
    store,
    sessions,
    activity,
    supervisor,
    scheduler,
    limiter: new LoginRateLimiter(),
  };
}

export async function appViews(manager: Manager): Promise<AppView[]> {
  const views: AppView[] = [];
  for (const app of manager.store.listApps()) {
    const runtime = manager.supervisor.status(app.id);
    const health = await evaluateHealth(runtime.status === "running", app.health);
    let status = runtime.status;
    if (runtime.status === "running" && health.healthOk === false) status = "unhealthy";
    views.push({
      ...app,
      status,
      pid: runtime.pid,
      lastStartedAt: runtime.lastStartedAt,
      healthOk: health.healthOk,
    });
  }
  return views;
}

export interface SiteInfo {
  url?: string;
  source?: "manual" | "detected";
  detectedUrl?: string;
}

export function siteInfo(manager: Manager, app: ManagedApp, browsingHost?: string): SiteInfo {
  const detected = detectSiteUrl(manager.supervisor.readLogs(app.id));
  if (detected) manager.store.setDetectedUrl(app.id, detected);
  const detectedUrl = detected || app.detectedUrl;
  if (app.siteUrl) return { url: app.siteUrl, source: "manual", detectedUrl };
  if (detectedUrl) return { url: resolveSiteUrl(detectedUrl, browsingHost), source: "detected", detectedUrl };
  return {};
}

export function publicUrls(manager: Manager): { https: string[]; http: string[] } {
  const hosts = ["127.0.0.1", ...lanAddresses()];
  return {
    https: hosts.map((host) => `https://${host}:${manager.config.httpsPort}`),
    http: hosts.map((host) => `http://${host}:${manager.config.httpPort}`),
  };
}

export function clientKey(req: IncomingMessage): string {
  return req.socket.remoteAddress || "unknown";
}
