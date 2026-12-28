import fs from "node:fs";
import path from "node:path";

export interface DataPaths {
  root: string;
  appsFile: string;
  settingsFile: string;
  authFile: string;
  sessionsFile: string;
  pidsFile: string;
  activityFile: string;
  logsDir: string;
  tlsDir: string;
  certPem: string;
  keyPem: string;
  certPfx: string;
  certCer: string;
}

export function getDataPaths(dataDir: string): DataPaths {
  const tlsDir = path.join(dataDir, "tls");
  return {
    root: dataDir,
    appsFile: path.join(dataDir, "apps.json"),
    settingsFile: path.join(dataDir, "settings.json"),
    authFile: path.join(dataDir, "auth.json"),
    sessionsFile: path.join(dataDir, "sessions.json"),
    pidsFile: path.join(dataDir, "pids.json"),
    activityFile: path.join(dataDir, "activity.jsonl"),
    logsDir: path.join(dataDir, "logs"),
    tlsDir,
    certPem: path.join(tlsDir, "cert.pem"),
    keyPem: path.join(tlsDir, "key.pem"),
    certPfx: path.join(tlsDir, "cert.pfx"),
    certCer: path.join(tlsDir, "cert.cer"),
  };
}

export function ensureDataDirs(paths: DataPaths): void {
  fs.mkdirSync(paths.root, { recursive: true });
  fs.mkdirSync(paths.logsDir, { recursive: true });
  fs.mkdirSync(paths.tlsDir, { recursive: true });
}
