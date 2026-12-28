import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isWindows } from "../process/platform.js";

export interface BrowseResult {
  path?: string;
  cancelled?: boolean;
  error?: string;
}

let browsing = false;

export function browseScriptPath(fromUrl = import.meta.url): string {
  return path.resolve(path.dirname(fileURLToPath(fromUrl)), "../../scripts/browse-folder.ps1");
}

export function windowsBrowseCommand(scriptPath = browseScriptPath()): { command: string; args: string[] } {
  return {
    command: "powershell.exe",
    args: ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
  };
}

export function linuxBrowseCommands(): Array<{ command: string; args: string[] }> {
  return [
    { command: "zenity", args: ["--file-selection", "--directory", "--title=Select the app folder"] },
    { command: "kdialog", args: ["--getexistingdirectory", ".", "--title", "Select the app folder"] },
    { command: "yad", args: ["--file-selection", "--directory", "--title=Select the app folder"] },
  ];
}

export async function browseForFolder(): Promise<BrowseResult> {
  if (browsing) return { error: "A folder picker is already open." };
  browsing = true;
  try {
    if (isWindows()) return await browseWindows();
    return await browseLinux();
  } finally {
    browsing = false;
  }
}

async function browseWindows(): Promise<BrowseResult> {
  const scriptPath = browseScriptPath();
  if (!fs.existsSync(scriptPath)) {
    return { error: "The folder picker script is missing. Type the folder path instead." };
  }
  const { command, args } = windowsBrowseCommand(scriptPath);
  const result = await runPicker(command, args);
  if (result.error) {
    return { error: "Could not open the Windows folder picker. Type the folder path instead." };
  }
  const selected = result.stdout.trim();
  if (!selected) return { cancelled: true };
  return { path: selected };
}

async function browseLinux(): Promise<BrowseResult> {
  for (const candidate of linuxBrowseCommands()) {
    const result = await runPicker(candidate.command, candidate.args);
    if (result.missing) continue;
    if (result.code === 1 && !result.stdout.trim()) return { cancelled: true };
    if (result.error || (result.code !== 0 && result.code !== 1)) {
      return { error: "Could not open the folder picker. Type the folder path instead." };
    }
    const selected = result.stdout.trim();
    if (!selected) return { cancelled: true };
    return { path: selected };
  }
  return { error: "No folder picker is installed. Type the folder path instead." };
}

function runPicker(
  command: string,
  args: string[],
): Promise<{ code: number | null; stdout: string; stderr: string; error?: string; missing?: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { windowsHide: false });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
      resolve({ code: 1, stdout, stderr: error.message, error: error.message, missing });
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}
