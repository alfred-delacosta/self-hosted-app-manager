import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tempStore } from "./helpers.ts";

describe("json store", () => {
  it("creates, reads, updates, and deletes apps", () => {
    const { store } = tempStore();
    const created = store.createApp({
      name: "Docs",
      cwd: "C:/apps/docs",
      startCommand: "npm run start",
      autoStart: true,
      useGlobalInterval: false,
      env: {},
      logRetentionDays: 7,
    });
    assert.equal(store.listApps().length, 1);
    assert.equal(store.getApp(created.id)?.name, "Docs");
    store.updateApp(created.id, { ...created, name: "Docs 2" });
    assert.equal(store.getApp(created.id)?.name, "Docs 2");
    assert.equal(store.deleteApp(created.id), true);
    assert.equal(store.listApps().length, 0);
  });

  it("saves global settings", () => {
    const { store } = tempStore();
    store.saveSettings({ checkIntervalMinutes: 5, applyIntervalToAll: true });
    assert.deepEqual(store.getSettings(), { checkIntervalMinutes: 5, applyIntervalToAll: true });
  });
});
