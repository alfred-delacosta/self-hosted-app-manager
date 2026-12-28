import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hashPassword, hashToken, verifyPassword, verifyToken } from "../src/auth/crypto.ts";
import { LoginRateLimiter } from "../src/auth/rate-limit.ts";
import { SessionService } from "../src/auth/session.ts";
import { tempStore } from "./helpers.ts";

describe("auth", () => {
  it("hashes and verifies passwords", async () => {
    const hashed = await hashPassword("correct horse");
    assert.equal(await verifyPassword("correct horse", hashed.hash, hashed.salt), true);
    assert.equal(await verifyPassword("wrong", hashed.hash, hashed.salt), false);
  });

  it("verifies API tokens", () => {
    const token = "abc123";
    assert.equal(verifyToken(token, hashToken(token)), true);
    assert.equal(verifyToken("nope", hashToken(token)), false);
  });

  it("creates sessions and rejects expired ones", () => {
    const { store } = tempStore();
    const sessions = new SessionService(store);
    const session = sessions.create(1000);
    assert.equal(sessions.get(session.id, 1001)?.id, session.id);
    assert.equal(sessions.get(session.id, session.expiresAt + 1), undefined);
  });

  it("checks CSRF tokens", () => {
    const { store } = tempStore();
    const sessions = new SessionService(store);
    const session = sessions.create();
    assert.equal(sessions.csrfOk(session, session.csrf), true);
    assert.equal(sessions.csrfOk(session, "bad"), false);
  });

  it("rate limits failed logins", () => {
    const limiter = new LoginRateLimiter(2, 1000);
    limiter.fail("ip", 0);
    limiter.fail("ip", 1);
    assert.equal(limiter.tooMany("ip", 2), true);
    limiter.succeed("ip");
    assert.equal(limiter.tooMany("ip", 3), false);
  });
});
