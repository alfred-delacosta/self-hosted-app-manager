import assert from "node:assert/strict";
import fs from "node:fs";
import { describe, it } from "node:test";
import { browseScriptPath, linuxBrowseCommands, linuxIconBrowseCommands, windowsBrowseCommand } from "../src/fs/browse.ts";

describe("folder browse helpers", () => {
  it("points at the Windows picker script", () => {
    const script = browseScriptPath();
    assert.equal(fs.existsSync(script), true);
    const command = windowsBrowseCommand(script);
    assert.equal(command.command, "powershell.exe");
    assert.deepEqual(command.args.slice(0, 5), ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File"]);
    assert.equal(command.args.at(-1), script);
  });

  it("lists Linux folder picker commands", () => {
    const commands = linuxBrowseCommands().map((item) => item.command);
    assert.deepEqual(commands, ["zenity", "kdialog", "yad"]);
  });

  it("ships a Windows icon picker script", () => {
    assert.equal(fs.existsSync(browseScriptPath(undefined, "browse-icon.ps1")), true);
  });

  it("filters Linux icon pickers to image files", () => {
    for (const candidate of linuxIconBrowseCommands()) {
      assert.ok(candidate.args.some((arg) => arg.includes("*.png") && arg.includes("*.svg")));
      assert.ok(!candidate.args.includes("--directory"));
    }
  });
});
