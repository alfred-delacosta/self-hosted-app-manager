import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateHealth } from "../src/health/check.ts";

describe("health", () => {
  it("treats a live process with no health check as on", async () => {
    const result = await evaluateHealth(true, undefined);
    assert.equal(result.on, true);
  });

  it("treats a dead process as off", async () => {
    const result = await evaluateHealth(false, { port: 9 });
    assert.equal(result.on, false);
  });

  it("requires port and URL checks when configured", async () => {
    const result = await evaluateHealth(
      true,
      { port: 1234, url: "http://127.0.0.1:1234/health" },
      {
        checkPort: async () => true,
        checkUrl: async () => false,
      },
    );
    assert.equal(result.on, false);
    assert.equal(result.healthOk, false);
  });
});
