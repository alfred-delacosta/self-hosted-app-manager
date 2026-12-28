import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clockMatches,
  intervalDue,
  missedClockToday,
  usesCustomSchedule,
  usesGlobalInterval,
} from "../src/scheduler/logic.ts";
import type { ManagedApp } from "../src/types.ts";

function app(partial: Partial<ManagedApp> = {}): ManagedApp {
  return {
    id: "1",
    name: "A",
    cwd: "C:/tmp",
    startCommand: "npm start",
    autoStart: false,
    useGlobalInterval: false,
    env: {},
    logRetentionDays: 7,
    createdAt: "",
    updatedAt: "",
    ...partial,
  };
}

describe("scheduler", () => {
  it("matches custom clock time and day", () => {
    const monday = new Date("2026-12-28T09:00:00");
    assert.equal(monday.getDay(), 1);
    assert.equal(
      clockMatches(app({ schedule: { enabled: true, time: "09:00", days: [1] } }), monday),
      true,
    );
  });

  it("catches a missed same-day clock window", () => {
    const later = new Date("2026-12-28T10:15:00");
    assert.equal(
      missedClockToday(app({ schedule: { enabled: true, time: "09:00", days: [1] } }), later, undefined),
      true,
    );
  });

  it("lets a custom schedule replace the global interval", () => {
    const scheduled = app({
      useGlobalInterval: true,
      schedule: { enabled: true, time: "09:00", days: [1] },
    });
    assert.equal(usesCustomSchedule(scheduled), true);
    assert.equal(usesGlobalInterval(scheduled, { checkIntervalMinutes: 15, applyIntervalToAll: true }), false);
  });

  it("applies the global interval per app or to all apps", () => {
    const opted = app({ useGlobalInterval: true });
    const plain = app({ id: "2" });
    assert.equal(usesGlobalInterval(opted, { checkIntervalMinutes: 15, applyIntervalToAll: false }), true);
    assert.equal(usesGlobalInterval(plain, { checkIntervalMinutes: 15, applyIntervalToAll: false }), false);
    assert.equal(usesGlobalInterval(plain, { checkIntervalMinutes: 15, applyIntervalToAll: true }), true);
  });

  it("leaves apps with no schedule alone", () => {
    const plain = app();
    assert.equal(usesCustomSchedule(plain), false);
    assert.equal(usesGlobalInterval(plain, { checkIntervalMinutes: 15, applyIntervalToAll: false }), false);
  });

  it("knows when an interval tick is due", () => {
    assert.equal(intervalDue(undefined, 15, 1000), true);
    assert.equal(intervalDue(0, 15, 14 * 60 * 1000), false);
    assert.equal(intervalDue(0, 15, 15 * 60 * 1000), true);
  });
});
