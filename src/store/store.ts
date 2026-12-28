import { randomUUID } from "node:crypto";
import type { DataPaths } from "../config/paths.js";
import type { AuthRecord, GlobalSettings, ManagedApp, PidRecord, SessionRecord } from "../types.js";
import { readJson, writeJson } from "./json.js";

const DEFAULT_SETTINGS: GlobalSettings = {
  checkIntervalMinutes: 15,
  applyIntervalToAll: false,
};

export class AppStore {
  constructor(private readonly paths: DataPaths) {}

  listApps(): ManagedApp[] {
    return readJson<ManagedApp[]>(this.paths.appsFile, []);
  }

  getApp(id: string): ManagedApp | undefined {
    return this.listApps().find((app) => app.id === id);
  }

  saveApps(apps: ManagedApp[]): void {
    writeJson(this.paths.appsFile, apps);
  }

  createApp(input: Omit<ManagedApp, "id" | "createdAt" | "updatedAt">): ManagedApp {
    const now = new Date().toISOString();
    const app: ManagedApp = { ...input, id: randomUUID(), createdAt: now, updatedAt: now };
    const apps = this.listApps();
    apps.push(app);
    this.saveApps(apps);
    return app;
  }

  updateApp(id: string, input: Omit<ManagedApp, "id" | "createdAt" | "updatedAt">): ManagedApp | undefined {
    const apps = this.listApps();
    const index = apps.findIndex((app) => app.id === id);
    if (index < 0) return undefined;
    const updated: ManagedApp = {
      ...apps[index],
      ...input,
      id,
      createdAt: apps[index].createdAt,
      updatedAt: new Date().toISOString(),
    };
    apps[index] = updated;
    this.saveApps(apps);
    return updated;
  }

  setDetectedUrl(id: string, detectedUrl: string): void {
    const apps = this.listApps();
    const app = apps.find((item) => item.id === id);
    if (!app || app.detectedUrl === detectedUrl) return;
    app.detectedUrl = detectedUrl;
    this.saveApps(apps);
  }

  deleteApp(id: string): boolean {
    const apps = this.listApps();
    const next = apps.filter((app) => app.id !== id);
    if (next.length === apps.length) return false;
    this.saveApps(next);
    return true;
  }

  getSettings(): GlobalSettings {
    return { ...DEFAULT_SETTINGS, ...readJson<Partial<GlobalSettings>>(this.paths.settingsFile, {}) };
  }

  saveSettings(settings: GlobalSettings): void {
    writeJson(this.paths.settingsFile, settings);
  }

  getAuth(): AuthRecord | undefined {
    return readJson<AuthRecord | undefined>(this.paths.authFile, undefined);
  }

  saveAuth(auth: AuthRecord): void {
    writeJson(this.paths.authFile, auth);
  }

  listSessions(): SessionRecord[] {
    return readJson<SessionRecord[]>(this.paths.sessionsFile, []);
  }

  saveSessions(sessions: SessionRecord[]): void {
    writeJson(this.paths.sessionsFile, sessions);
  }

  listPids(): PidRecord[] {
    return readJson<PidRecord[]>(this.paths.pidsFile, []);
  }

  savePids(pids: PidRecord[]): void {
    writeJson(this.paths.pidsFile, pids);
  }

  exportApps(): { apps: ManagedApp[]; settings: GlobalSettings } {
    return { apps: this.listApps(), settings: this.getSettings() };
  }

  importApps(payload: { apps?: ManagedApp[]; settings?: GlobalSettings }): void {
    if (payload.apps) this.saveApps(payload.apps);
    if (payload.settings) this.saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
  }
}
