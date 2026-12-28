import type { ActivityLog } from "../activity/log.js";
import type { ProcessSupervisor } from "../process/supervisor.js";
import type { AppStore } from "../store/store.js";
import type { ManagedApp } from "../types.js";
import { evaluateHealth } from "../health/check.js";
import { clockMatches, intervalDue, isoDate, missedClockToday, usesCustomSchedule, usesGlobalInterval } from "./logic.js";

export class Scheduler {
  private timer?: NodeJS.Timeout;
  private lastIntervalTick?: number;
  private clockRuns = new Map<string, string>();
  private started = false;

  constructor(
    private readonly store: AppStore,
    private readonly supervisor: ProcessSupervisor,
    private readonly activity: ActivityLog,
    private readonly ensureOn: (app: ManagedApp, actor: "schedule" | "system") => Promise<void>,
  ) {}

  start(): void {
    if (this.started) return;
    this.started = true;
    void this.tick(true);
    this.timer = setInterval(() => {
      void this.tick(false);
    }, 15000);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.started = false;
  }

  async tick(startup: boolean, now = new Date()): Promise<void> {
    const settings = this.store.getSettings();
    const apps = this.store.listApps();

    if (startup) {
      for (const app of apps.filter((item) => item.autoStart)) {
        await this.ensureOn(app, "system");
      }
    }

    for (const app of apps) {
      if (!usesCustomSchedule(app)) continue;
      const last = this.clockRuns.get(app.id);
      if (clockMatches(app, now) || (startup && missedClockToday(app, now, last))) {
        this.clockRuns.set(app.id, isoDate(now));
        await this.ensureOn(app, "schedule");
      }
    }

    if (intervalDue(this.lastIntervalTick, settings.checkIntervalMinutes, now.getTime()) || startup) {
      this.lastIntervalTick = now.getTime();
      for (const app of apps) {
        if (usesGlobalInterval(app, settings)) {
          await this.ensureOn(app, "schedule");
        }
      }
    }
  }
}

export async function ensureAppOn(
  app: ManagedApp,
  supervisor: ProcessSupervisor,
  activity: ActivityLog,
  actor: "schedule" | "system",
): Promise<void> {
  const runtime = supervisor.status(app.id);
  const health = await evaluateHealth(runtime.status === "running", app.health);
  if (health.on) return;
  if (runtime.status === "running" && health.healthOk === false) {
    activity.append(actor, "restart-unhealthy", app.id, app.name);
    await supervisor.restart(app);
    return;
  }
  activity.append(actor, "start", app.id, app.name);
  await supervisor.start(app);
}
