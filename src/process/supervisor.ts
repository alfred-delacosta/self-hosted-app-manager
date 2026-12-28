import fs from "node:fs";
import path from "node:path";
import type { ChildProcess } from "node:child_process";
import type { AppStore } from "../store/store.js";
import type { AppStatus, ManagedApp, PidRecord } from "../types.js";
import { pidAlive, spawnApp, stopProcessTree } from "./platform.js";

export interface SupervisorDeps {
  spawnApp: typeof spawnApp;
  pidAlive: typeof pidAlive;
  stopProcessTree: typeof stopProcessTree;
  now: () => Date;
  wait: (ms: number) => Promise<void>;
  gracefulMs: number;
}

const defaultDeps: SupervisorDeps = {
  spawnApp,
  pidAlive,
  stopProcessTree,
  now: () => new Date(),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  gracefulMs: 8000,
};

interface LiveProc {
  child?: ChildProcess;
  pid: number;
  startedAt: string;
  stopping: boolean;
}

export class ProcessSupervisor {
  private live = new Map<string, LiveProc>();
  private locks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly store: AppStore,
    private readonly logsDir: string,
    private readonly deps: SupervisorDeps = defaultDeps,
  ) {}

  recover(): void {
    const kept: PidRecord[] = [];
    for (const record of this.store.listPids()) {
      if (this.deps.pidAlive(record.pid)) {
        this.live.set(record.appId, {
          pid: record.pid,
          startedAt: record.startedAt,
          stopping: false,
        });
        kept.push(record);
      }
    }
    this.store.savePids(kept);
  }

  status(appId: string): { status: AppStatus; pid?: number; lastStartedAt?: string } {
    const live = this.live.get(appId);
    if (!live) return { status: "stopped" };
    if (!this.deps.pidAlive(live.pid)) {
      this.forget(appId);
      return { status: "stopped" };
    }
    if (live.stopping) return { status: "stopping", pid: live.pid, lastStartedAt: live.startedAt };
    return { status: "running", pid: live.pid, lastStartedAt: live.startedAt };
  }

  isRunning(appId: string): boolean {
    return this.status(appId).status === "running" || this.status(appId).status === "stopping";
  }

  async start(app: ManagedApp): Promise<void> {
    await this.withLock(app.id, async () => {
      const current = this.status(app.id);
      if (current.status === "running" || current.status === "starting") return;
      const logFile = this.logPath(app.id);
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      this.rotateIfNeeded(logFile);
      const env = { ...process.env, ...app.env };
      const child = this.deps.spawnApp(app.startCommand, app.cwd, env);
      if (!child.pid) throw new Error(`Failed to start ${app.name}`);
      const startedAt = this.deps.now().toISOString();
      this.live.set(app.id, { child, pid: child.pid, startedAt, stopping: false });
      this.persist();
      const stream = fs.createWriteStream(logFile, { flags: "a" });
      stream.write(`\n[${startedAt}] start ${app.startCommand}\n`);
      child.stdout?.on("data", (chunk) => stream.write(chunk));
      child.stderr?.on("data", (chunk) => stream.write(chunk));
      child.on("exit", (code) => {
        stream.write(`[${this.deps.now().toISOString()}] exit ${code ?? ""}\n`);
        stream.end();
        const live = this.live.get(app.id);
        if (live?.pid === child.pid) this.forget(app.id);
      });
    });
  }

  async stop(app: ManagedApp): Promise<void> {
    await this.withLock(app.id, async () => {
      const live = this.live.get(app.id);
      if (!live) return;
      live.stopping = true;
      await this.deps.stopProcessTree(live.pid, false);
      const deadline = Date.now() + this.deps.gracefulMs;
      while (Date.now() < deadline && this.deps.pidAlive(live.pid)) {
        await this.deps.wait(200);
      }
      if (this.deps.pidAlive(live.pid)) {
        await this.deps.stopProcessTree(live.pid, true);
      }
      this.forget(app.id);
    });
  }

  async restart(app: ManagedApp): Promise<void> {
    await this.stop(app);
    await this.start(app);
  }

  readLogs(appId: string, maxChars = 20000): string {
    const file = this.logPath(appId);
    if (!fs.existsSync(file)) return "";
    const text = fs.readFileSync(file, "utf8");
    return text.length > maxChars ? text.slice(-maxChars) : text;
  }

  logPath(appId: string): string {
    return path.join(this.logsDir, `${appId}.log`);
  }

  private forget(appId: string): void {
    this.live.delete(appId);
    this.persist();
  }

  private persist(): void {
    const records: PidRecord[] = [...this.live.entries()].map(([appId, live]) => ({
      appId,
      pid: live.pid,
      startedAt: live.startedAt,
    }));
    this.store.savePids(records);
  }

  private rotateIfNeeded(file: string): void {
    if (!fs.existsSync(file)) return;
    const size = fs.statSync(file).size;
    if (size < 1_000_000) return;
    fs.renameSync(file, `${file}.1`);
  }

  private async withLock<T>(appId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(appId) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(appId, previous.then(() => current));
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(appId) === current) this.locks.delete(appId);
    }
  }
}

export function needsForceKill(aliveAfterGrace: boolean): boolean {
  return aliveAfterGrace;
}
