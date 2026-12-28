import fs from "node:fs";
import type { ActivityEntry, Actor } from "../types.js";

export class ActivityLog {
  constructor(private readonly filePath: string) {}

  append(actor: Actor, action: string, appId?: string, detail?: string): ActivityEntry {
    const entry: ActivityEntry = {
      at: new Date().toISOString(),
      actor,
      action,
      appId,
      detail,
    };
    fs.appendFileSync(this.filePath, `${JSON.stringify(entry)}\n`, "utf8");
    return entry;
  }

  list(limit = 200): ActivityEntry[] {
    if (!fs.existsSync(this.filePath)) return [];
    const lines = fs.readFileSync(this.filePath, "utf8").split(/\r?\n/).filter(Boolean);
    return lines
      .slice(-limit)
      .map((line) => JSON.parse(line) as ActivityEntry)
      .reverse();
  }
}
