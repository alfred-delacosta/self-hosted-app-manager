import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveTheme } from "../src/theme.ts";

describe("theme resolution", () => {
  it("honors explicit light and dark", () => {
    assert.equal(resolveTheme("light", true), "light");
    assert.equal(resolveTheme("dark", false), "dark");
  });

  it("follows the OS when preference is system", () => {
    assert.equal(resolveTheme("system", true), "dark");
    assert.equal(resolveTheme("system", false), "light");
  });
});
