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

export function browseScriptPath(fromUrl = import.meta.url, script = "browse-folder.ps1"): string {
  return path.resolve(path.dirname(fileURLToPath(fromUrl)), "../../scripts", script);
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

export function linuxIconBrowseCommands(): Array<{ command: string; args: string[] }> {
  const patterns = "*.png *.jpg *.jpeg *.gif *.webp *.svg *.ico";
  return [
    { command: "zenity", args: ["--file-selection", "--title=Select the app icon", `--file-filter=Images | ${patterns}`] },
    { command: "kdialog", args: ["--getopenfilename", ".", `${patterns}|Images`, "--title", "Select the app icon"] },
    { command: "yad", args: ["--file-selection", "--title=Select the app icon", `--file-filter=Images | ${patterns}`] },
  ];
}

interface PickerKind {
  noun: string;
  script: string;
  linux: () => Array<{ command: string; args: string[] }>;
}

const FOLDER_PICKER: PickerKind = { noun: "folder", script: "browse-folder.ps1", linux: linuxBrowseCommands };
const ICON_PICKER: PickerKind = { noun: "icon", script: "browse-icon.ps1", linux: linuxIconBrowseCommands };

export function browseForFolder(): Promise<BrowseResult> {
  return browse(FOLDER_PICKER);
}

export function browseForIcon(): Promise<BrowseResult> {
  return browse(ICON_PICKER);
}

async function browse(kind: PickerKind): Promise<BrowseResult> {
  if (browsing) return { error: "A file picker is already open." };
  browsing = true;
  try {
    if (isWindows()) return await browseWindows(kind);
    return await browseLinux(kind);
  } finally {
    browsing = false;
  }
}

async function browseWindows(kind: PickerKind): Promise<BrowseResult> {
  const scriptPath = browseScriptPath(import.meta.url, kind.script);
  if (!fs.existsSync(scriptPath)) {
    return { error: `The ${kind.noun} picker script is missing. Type the ${kind.noun} path instead.` };
  }
  const { command, args } = windowsBrowseCommand(scriptPath);
  const result = await runPicker(command, args);
  if (result.error) {
    return { error: `Could not open the Windows ${kind.noun} picker. Type the ${kind.noun} path instead.` };
  }
  const selected = result.stdout.trim();
  if (!selected) return { cancelled: true };
  return { path: selected };
}

async function browseLinux(kind: PickerKind): Promise<BrowseResult> {
  for (const candidate of kind.linux()) {
    const result = await runPicker(candidate.command, candidate.args);
    if (result.missing) continue;
    if (result.code === 1 && !result.stdout.trim()) return { cancelled: true };
    if (result.error || (result.code !== 0 && result.code !== 1)) {
      return { error: `Could not open the ${kind.noun} picker. Type the ${kind.noun} path instead.` };
    }
    const selected = result.stdout.trim();
    if (!selected) return { cancelled: true };
    return { path: selected };
  }
  return { error: `No ${kind.noun} picker is installed. Type the ${kind.noun} path instead.` };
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
