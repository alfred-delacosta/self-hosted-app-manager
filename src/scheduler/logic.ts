import type { GlobalSettings, ManagedApp } from "../types.js";

export function usesCustomSchedule(app: ManagedApp): boolean {
  return Boolean(app.schedule?.enabled);
}

export function usesGlobalInterval(app: ManagedApp, settings: GlobalSettings): boolean {
  if (usesCustomSchedule(app)) return false;
  return settings.applyIntervalToAll || app.useGlobalInterval;
}

export function clockMatches(app: ManagedApp, now: Date): boolean {
  if (!app.schedule?.enabled) return false;
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const time = `${hh}:${mm}`;
  return app.schedule.time === time && app.schedule.days.includes(now.getDay());
}

export function missedClockToday(app: ManagedApp, now: Date, lastRunDate: string | undefined): boolean {
  if (!app.schedule?.enabled) return false;
  if (!app.schedule.days.includes(now.getDay())) return false;
  const today = isoDate(now);
  if (lastRunDate === today) return false;
  const [hours, minutes] = app.schedule.time.split(":").map(Number);
  const scheduled = new Date(now);
  scheduled.setHours(hours, minutes, 0, 0);
  return now.getTime() >= scheduled.getTime();
}

export function isoDate(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function intervalDue(lastTick: number | undefined, intervalMinutes: number, now: number): boolean {
  if (lastTick === undefined) return true;
  return now - lastTick >= intervalMinutes * 60 * 1000;
}
