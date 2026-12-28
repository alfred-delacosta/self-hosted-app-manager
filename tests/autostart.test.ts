import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ActivityLog } from "../src/activity/log.ts";
import { ProcessSupervisor } from "../src/process/supervisor.ts";
import { Scheduler } from "../src/scheduler/scheduler.ts";
import { tempStore } from "./helpers.ts";

describe("auto-start", () => {
  it("starts auto-start apps on scheduler startup tick", async () => {
    const { paths, store } = tempStore();
    const started: string[] = [];
    store.createApp({
      name: "Auto",
      cwd: process.cwd(),
      startCommand: "echo hi",
      autoStart: true,
      useGlobalInterval: false,
      env: {},
      logRetentionDays: 7,
    });
    store.createApp({
      name: "Manual",
      cwd: process.cwd(),
      startCommand: "echo hi",
      autoStart: false,
      useGlobalInterval: false,
      env: {},
      logRetentionDays: 7,
    });
    const supervisor = new ProcessSupervisor(store, paths.logsDir);
    const activity = new ActivityLog(paths.activityFile);
    const scheduler = new Scheduler(store, supervisor, activity, async (app) => {
      started.push(app.name);
    });
    await scheduler.tick(true, new Date("2026-12-27T08:00:00"));
    assert.deepEqual(started, ["Auto"]);
  });
});
