import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ActivityLog } from "../src/activity/log.ts";
import { tempStore } from "./helpers.ts";

describe("activity log", () => {
  it("records UI, MCP, and schedule actions", () => {
    const { paths } = tempStore();
    const log = new ActivityLog(paths.activityFile);
    log.append("ui", "start", "a", "Docs");
    log.append("mcp", "stop", "a", "Docs");
    log.append("schedule", "start", "a", "Docs");
    const entries = log.list();
    assert.equal(entries.length, 3);
    assert.deepEqual(
      entries.map((entry) => entry.actor).sort(),
      ["mcp", "schedule", "ui"],
    );
  });
});
