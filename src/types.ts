export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";
export type Actor = "ui" | "mcp" | "schedule" | "system";
export type AppStatus = "running" | "stopped" | "unhealthy" | "starting" | "stopping";

export interface HealthCheck {
  port?: number;
  url?: string;
}

export interface AppSchedule {
  enabled: boolean;
  time: string;
  days: number[];
}

export interface ManagedApp {
  id: string;
  name: string;
  cwd: string;
  iconPath?: string;
  siteUrl?: string;
  detectedUrl?: string;
  startCommand: string;
  autoStart: boolean;
  health?: HealthCheck;
  schedule?: AppSchedule;
  useGlobalInterval: boolean;
  env: Record<string, string>;
  logRetentionDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalSettings {
  checkIntervalMinutes: number;
  applyIntervalToAll: boolean;
}

export interface AuthRecord {
  passwordHash: string;
  passwordSalt: string;
  apiTokenHash: string;
  sessionSecret: string;
}

export interface SessionRecord {
  id: string;
  csrf: string;
  createdAt: number;
  expiresAt: number;
}

export interface PidRecord {
  appId: string;
  pid: number;
  startedAt: string;
}

export interface ActivityEntry {
  at: string;
  actor: Actor;
  action: string;
  appId?: string;
  detail?: string;
}

export interface RuntimeConfig {
  host: string;
  httpsPort: number;
  httpPort: number;
  dataDir: string;
  repoRoot: string;
}

export interface AppView extends ManagedApp {
  status: AppStatus;
  pid?: number;
  lastStartedAt?: string;
  healthOk?: boolean;
}
