import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";
import { ProcessSupervisor, needsForceKill } from "../src/process/supervisor.ts";
import type { ManagedApp } from "../src/types.ts";
import { tempStore } from "./helpers.ts";

function fakeApp(): ManagedApp {
  return {
    id: "app1",
    name: "Demo",
    cwd: process.cwd(),
    startCommand: "echo hi",
    autoStart: false,
    useGlobalInterval: false,
    env: {},
    logRetentionDays: 7,
    createdAt: "",
    updatedAt: "",
  };
}

describe("process supervisor", () => {
  it("starts once even if start is called twice", async () => {
    const { paths, store } = tempStore();
    let spawns = 0;
    const supervisor = new ProcessSupervisor(store, paths.logsDir, {
      spawnApp: () => {
        spawns += 1;
        const child = new EventEmitter() as EventEmitter & { pid: number; stdout: EventEmitter; stderr: EventEmitter };
        child.pid = 4242;
        child.stdout = new EventEmitter();
        child.stderr = new EventEmitter();
        return child as never;
      },
      pidAlive: () => true,
      stopProcessTree: async () => undefined,
      now: () => new Date("2026-12-27T12:00:00Z"),
      wait: async () => undefined,
      gracefulMs: 10,
    });
    const app = fakeApp();
    await Promise.all([supervisor.start(app), supervisor.start(app)]);
    assert.equal(spawns, 1);
    assert.equal(supervisor.status(app.id).status, "running");
  });

  it("force-kills when the process stays alive after graceful stop", async () => {
    const { paths, store } = tempStore();
    const stops: boolean[] = [];
    let alive = true;
    const supervisor = new ProcessSupervisor(store, paths.logsDir, {
      spawnApp: () => {
        const child = new EventEmitter() as EventEmitter & { pid: number; stdout: EventEmitter; stderr: EventEmitter };
        child.pid = 99;
        child.stdout = new EventEmitter();
        child.stderr = new EventEmitter();
        return child as never;
      },
      pidAlive: () => alive,
      stopProcessTree: async (_pid, force) => {
        stops.push(force);
        if (force) alive = false;
      },
      now: () => new Date(),
      wait: async () => undefined,
      gracefulMs: 0,
    });
    const app = fakeApp();
    await supervisor.start(app);
    await supervisor.stop(app);
    assert.deepEqual(stops, [false, true]);
    assert.equal(needsForceKill(true), true);
  });

  it("recovers a still-living PID", () => {
    const { paths, store } = tempStore();
    store.savePids([{ appId: "app1", pid: 55, startedAt: "2026-12-27T00:00:00.000Z" }]);
    const supervisor = new ProcessSupervisor(store, paths.logsDir, {
      spawnApp: () => {
        throw new Error("should not spawn");
      },
      pidAlive: (pid) => pid === 55,
      stopProcessTree: async () => undefined,
      now: () => new Date(),
      wait: async () => undefined,
      gracefulMs: 10,
    });
    supervisor.recover();
    assert.equal(supervisor.status("app1").pid, 55);
  });
});
