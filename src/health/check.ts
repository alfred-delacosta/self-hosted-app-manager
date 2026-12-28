import net from "node:net";
import type { HealthCheck } from "../types.js";

export interface HealthDeps {
  checkPort: (port: number, host?: string) => Promise<boolean>;
  checkUrl: (url: string) => Promise<boolean>;
}

export function checkPort(port: number, host = "127.0.0.1", timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (ok: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.on("connect", () => done(true));
    socket.on("timeout", () => done(false));
    socket.on("error", () => done(false));
  });
}

export async function checkUrl(url: string, timeoutMs = 2500): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "manual" });
    return response.status >= 200 && response.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const defaultHealthDeps: HealthDeps = { checkPort, checkUrl };

export async function evaluateHealth(
  processRunning: boolean,
  health: HealthCheck | undefined,
  deps: HealthDeps = defaultHealthDeps,
): Promise<{ on: boolean; healthOk?: boolean }> {
  if (!processRunning) return { on: false, healthOk: health ? false : undefined };
  if (!health || (!health.port && !health.url)) return { on: true };
  let healthOk = true;
  if (health.port) healthOk = healthOk && (await deps.checkPort(health.port));
  if (health.url) healthOk = healthOk && (await deps.checkUrl(health.url));
  return { on: healthOk, healthOk };
}
