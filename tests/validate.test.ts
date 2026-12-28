import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateAppInput } from "../src/validate.ts";

describe("app validation", () => {
  it("rejects missing folder and empty command", () => {
    const result = validateAppInput({ name: "A", cwd: "", startCommand: "" }, { requireExistingDir: false });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes("Folder")));
    assert.ok(result.errors.some((error) => error.includes("Start command")));
  });

  it("rejects invalid schedule and health fields", () => {
    const result = validateAppInput(
      {
        name: "A",
        cwd: "C:/tmp",
        startCommand: "npm start",
        healthPort: "99999",
        healthUrl: "ftp://x",
        scheduleEnabled: true,
        scheduleTime: "25:00",
        scheduleDays: [],
      },
      { requireExistingDir: false },
    );
    assert.equal(result.ok, false);
  });

  it("accepts a valid app", () => {
    const result = validateAppInput(
      { name: "A", cwd: "C:/tmp", startCommand: "npm run start", scheduleEnabled: true, scheduleTime: "09:00", scheduleDays: [1, 2] },
      { requireExistingDir: false },
    );
    assert.equal(result.ok, true);
    assert.equal(result.value?.schedule?.time, "09:00");
  });
});
