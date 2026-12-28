import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { MAX_ICON_BYTES, validateAppInput } from "../src/validate.ts";
import { tempDir } from "./helpers.ts";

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

  it("accepts an existing image icon and strips surrounding quotes", () => {
    const icon = path.join(tempDir("sham-icon-"), "app.png");
    fs.writeFileSync(icon, "png");
    const result = validateAppInput({ name: "A", cwd: "C:/tmp", startCommand: "npm start", iconPath: `"${icon}"` }, { requireExistingDir: false });
    assert.equal(result.ok, true);
    assert.equal(result.value?.iconPath, icon);
  });

  it("leaves the icon unset when the field is empty", () => {
    const result = validateAppInput({ name: "A", cwd: "C:/tmp", startCommand: "npm start", iconPath: "  " }, { requireExistingDir: false });
    assert.equal(result.ok, true);
    assert.equal(result.value?.iconPath, undefined);
  });

  it("accepts an http website URL override and rejects other schemes", () => {
    const base = { name: "A", cwd: "C:/tmp", startCommand: "npm start" };
    const ok = validateAppInput({ ...base, siteUrl: "http://192.168.1.10:3000" }, { requireExistingDir: false });
    assert.equal(ok.value?.siteUrl, "http://192.168.1.10:3000/");
    const empty = validateAppInput({ ...base, siteUrl: "" }, { requireExistingDir: false });
    assert.equal(empty.value?.siteUrl, undefined);
    const bad = validateAppInput({ ...base, siteUrl: "javascript:alert(1)" }, { requireExistingDir: false });
    assert.match(bad.errors.join(" "), /Website URL/);
  });

  it("rejects missing, non-image, and oversized icons", () => {
    const dir = tempDir("sham-icon-");
    const text = path.join(dir, "notes.txt");
    fs.writeFileSync(text, "x");
    const big = path.join(dir, "big.png");
    fs.writeFileSync(big, Buffer.alloc(MAX_ICON_BYTES + 1));
    const check = (iconPath: string) =>
      validateAppInput({ name: "A", cwd: "C:/tmp", startCommand: "npm start", iconPath }, { requireExistingDir: false }).errors.join(" ");
    assert.match(check(path.join(dir, "missing.png")), /not found/);
    assert.match(check(text), /PNG, JPG/);
    assert.match(check(big), /2 MB/);
  });
});
