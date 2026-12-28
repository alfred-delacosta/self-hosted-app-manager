import type { AppStore } from "../store/store.js";
import type { SessionRecord } from "../types.js";
import { randomToken } from "./crypto.js";

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

export class SessionService {
  constructor(private readonly store: AppStore) {}

  create(now = Date.now()): SessionRecord {
    const session: SessionRecord = {
      id: randomToken(24),
      csrf: randomToken(16),
      createdAt: now,
      expiresAt: now + SESSION_MS,
    };
    const sessions = this.prune(now);
    sessions.push(session);
    this.store.saveSessions(sessions);
    return session;
  }

  get(id: string | undefined, now = Date.now()): SessionRecord | undefined {
    if (!id) return undefined;
    const sessions = this.prune(now);
    this.store.saveSessions(sessions);
    return sessions.find((session) => session.id === id);
  }

  destroy(id: string | undefined): void {
    if (!id) return;
    this.store.saveSessions(this.store.listSessions().filter((session) => session.id !== id));
  }

  csrfOk(session: SessionRecord | undefined, token: string | undefined): boolean {
    return Boolean(session && token && session.csrf === token);
  }

  private prune(now: number): SessionRecord[] {
    return this.store.listSessions().filter((session) => session.expiresAt > now);
  }
}
