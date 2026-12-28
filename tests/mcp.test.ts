import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, hashToken } from "../src/auth/crypto.ts";
import { getAppTool, listAppsTool, requireApiToken, startAppTool } from "../src/mcp/tools.ts";
import type { Manager } from "../src/manager.ts";
import { ActivityLog } from "../src/activity/log.ts";
import { SessionService } from "../src/auth/session.ts";
import { LoginRateLimiter } from "../src/auth/rate-limit.ts";
import { ProcessSupervisor } from "../src/process/supervisor.ts";
import { Scheduler } from "../src/scheduler/scheduler.ts";
import { tempStore } from "./helpers.ts";

async function fakeManager(): Promise<Manager> {
  const { paths, store } = tempStore();
  const hashed = await hashPassword("password1");
  store.saveAuth({
    passwordHash: hashed.hash,
    passwordSalt: hashed.salt,
    apiTokenHash: hashToken("secret-token"),
    sessionSecret: "x",
  });
  store.createApp({
    name: "Docs",
    cwd: process.cwd(),
    startCommand: "echo hi",
    autoStart: false,
    useGlobalInterval: false,
    env: {},
    logRetentionDays: 7,
  });
  const supervisor = new ProcessSupervisor(store, paths.logsDir, {
    spawnApp: () => {
      throw new Error("no spawn in this test");
    },
    pidAlive: () => false,
    stopProcessTree: async () => undefined,
    now: () => new Date(),
    wait: async () => undefined,
    gracefulMs: 1,
  });
  const activity = new ActivityLog(paths.activityFile);
  return {
    config: { host: "127.0.0.1", httpsPort: 8787, httpPort: 8788, dataDir: paths.root, repoRoot: process.cwd() },
    paths,
    store,
    sessions: new SessionService(store),
    activity,
    supervisor,
    scheduler: new Scheduler(store, supervisor, activity, async () => undefined),
    limiter: new LoginRateLimiter(),
  };
}

describe("mcp tools", () => {
  it("requires a bearer token", async () => {
    const manager = await fakeManager();
    assert.equal(requireApiToken(manager, undefined), false);
    assert.equal(requireApiToken(manager, "Bearer wrong"), false);
    assert.equal(requireApiToken(manager, "Bearer secret-token"), true);
  });

  it("lists apps and errors on unknown apps", async () => {
    const manager = await fakeManager();
    const apps = await listAppsTool(manager);
    assert.equal(apps[0]?.name, "Docs");
    await assert.rejects(() => getAppTool(manager, "missing"), /Unknown app/);
  });

  it("records MCP start attempts through the supervisor", async () => {
    const manager = await fakeManager();
    await assert.rejects(() => startAppTool(manager, "Docs"), /no spawn/);
  });
});
