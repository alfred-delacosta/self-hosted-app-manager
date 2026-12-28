import fs from "node:fs";
import path from "node:path";
import type { AppSchedule, HealthCheck, ManagedApp } from "./types.js";

export const ICON_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export const MAX_ICON_BYTES = 2 * 1024 * 1024;

export function iconFileError(iconPath: string): string | undefined {
  if (!ICON_TYPES[path.extname(iconPath).toLowerCase()]) {
    return "Icon must be a PNG, JPG, GIF, WebP, SVG, or ICO file.";
  }
  try {
    const stat = fs.statSync(iconPath);
    if (!stat.isFile()) return "Icon must be a file.";
    if (stat.size > MAX_ICON_BYTES) return "Icon must be 2 MB or smaller.";
  } catch {
    return "Icon file was not found.";
  }
  return undefined;
}

export interface AppInput {
  name?: string;
  cwd?: string;
  iconPath?: string;
  siteUrl?: string;
  startCommand?: string;
  autoStart?: boolean;
  healthPort?: string | number;
  healthUrl?: string;
  scheduleEnabled?: boolean;
  scheduleTime?: string;
  scheduleDays?: number[] | string;
  useGlobalInterval?: boolean;
  envText?: string;
  logRetentionDays?: string | number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  value?: Omit<ManagedApp, "id" | "createdAt" | "updatedAt">;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseEnvText(text: string | undefined): Record<string, string> {
  const env: Record<string, string> = {};
  if (!text) return env;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return env;
}

export function parseDays(input: number[] | string | undefined): number[] {
  if (Array.isArray(input)) {
    return [...new Set(input.map(Number).filter((d) => d >= 0 && d <= 6))].sort();
  }
  if (!input) return [0, 1, 2, 3, 4, 5, 6];
  return parseDays(
    String(input)
      .split(",")
      .map((part) => Number(part.trim())),
  );
}

export function validateAppInput(input: AppInput, options?: { requireExistingDir?: boolean }): ValidationResult {
  const errors: string[] = [];
  const name = (input.name || "").trim();
  const cwd = (input.cwd || "").trim();
  const startCommand = (input.startCommand || "").trim();
  const iconPath = (input.iconPath || "").trim().replace(/^"(.*)"$/, "$1");

  if (!name) errors.push("Name is required.");
  if (!cwd) errors.push("Folder is required.");
  if (!startCommand) errors.push("Start command is required.");

  if (cwd && options?.requireExistingDir !== false) {
    try {
      if (!fs.existsSync(cwd) || !fs.statSync(cwd).isDirectory()) {
        errors.push("Folder must exist and be a directory.");
      }
    } catch {
      errors.push("Folder must exist and be a directory.");
    }
  }

  if (iconPath) {
    const iconError = iconFileError(iconPath);
    if (iconError) errors.push(iconError);
  }

  let siteUrl: string | undefined;
  if (input.siteUrl && input.siteUrl.trim()) {
    try {
      const url = new URL(input.siteUrl.trim());
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        errors.push("Website URL must start with http:// or https://.");
      } else {
        siteUrl = url.href;
      }
    } catch {
      errors.push("Website URL is not valid.");
    }
  }

  const health: HealthCheck = {};
  if (input.healthPort !== undefined && String(input.healthPort).trim() !== "") {
    const port = Number(input.healthPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push("Health port must be a number from 1 to 65535.");
    } else {
      health.port = port;
    }
  }
  if (input.healthUrl && input.healthUrl.trim()) {
    try {
      const url = new URL(input.healthUrl.trim());
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        errors.push("Health URL must start with http:// or https://.");
      } else {
        health.url = url.toString();
      }
    } catch {
      errors.push("Health URL is not valid.");
    }
  }

  let schedule: AppSchedule | undefined;
  if (input.scheduleEnabled) {
    const time = (input.scheduleTime || "").trim();
    if (!TIME_RE.test(time)) {
      errors.push("Schedule time must use 24-hour HH:MM.");
    }
    const days = parseDays(input.scheduleDays);
    if (days.length === 0) errors.push("Pick at least one schedule day.");
    schedule = { enabled: true, time, days };
  } else if (input.scheduleTime) {
    schedule = {
      enabled: false,
      time: TIME_RE.test(input.scheduleTime) ? input.scheduleTime : "09:00",
      days: parseDays(input.scheduleDays),
    };
  }

  const retention = input.logRetentionDays === undefined || input.logRetentionDays === ""
    ? 7
    : Number(input.logRetentionDays);
  if (!Number.isInteger(retention) || retention < 1 || retention > 90) {
    errors.push("Log retention must be from 1 to 90 days.");
  }

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    value: {
      name,
      cwd,
      iconPath: iconPath || undefined,
      siteUrl,
      startCommand,
      autoStart: Boolean(input.autoStart),
      health: health.port || health.url ? health : undefined,
      schedule,
      useGlobalInterval: Boolean(input.useGlobalInterval),
      env: parseEnvText(input.envText),
      logRetentionDays: retention,
    },
  };
}
