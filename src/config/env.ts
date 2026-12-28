import fs from "node:fs";
import path from "node:path";
import type { RuntimeConfig } from "../types.js";

export interface EnvMap {
  [key: string]: string | undefined;
}

export function parseEnvFile(contents: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

export function loadEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  return parseEnvFile(fs.readFileSync(filePath, "utf8"));
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid port: ${value}`);
  }
  return port;
}

export function resolveRuntimeConfig(
  env: EnvMap,
  repoRoot: string,
  cwd = process.cwd(),
): RuntimeConfig {
  const host = env.HOST?.trim() || "0.0.0.0";
  const httpsPort = parsePort(env.HTTPS_PORT || env.PORT, 8787);
  const httpPort = parsePort(env.HTTP_PORT, 8788);
  const dataDir = env.DATA_DIR?.trim()
    ? path.resolve(cwd, env.DATA_DIR.trim())
    : path.join(repoRoot, "data");
  return { host, httpsPort, httpPort, dataDir, repoRoot };
}

export function loadRuntimeConfig(repoRoot: string, cwd = process.cwd()): RuntimeConfig {
  const fileEnv = loadEnvFile(path.join(repoRoot, ".env"));
  const merged: EnvMap = { ...fileEnv, ...process.env };
  return resolveRuntimeConfig(merged, repoRoot, cwd);
}
