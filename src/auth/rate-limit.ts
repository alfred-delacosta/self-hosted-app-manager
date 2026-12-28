export class LoginRateLimiter {
  private attempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxAttempts = 8,
    private readonly windowMs = 15 * 60 * 1000,
  ) {}

  tooMany(key: string, now = Date.now()): boolean {
    const entry = this.attempts.get(key);
    if (!entry || entry.resetAt <= now) return false;
    return entry.count >= this.maxAttempts;
  }

  fail(key: string, now = Date.now()): void {
    const entry = this.attempts.get(key);
    if (!entry || entry.resetAt <= now) {
      this.attempts.set(key, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    entry.count += 1;
  }

  succeed(key: string): void {
    this.attempts.delete(key);
  }
}
