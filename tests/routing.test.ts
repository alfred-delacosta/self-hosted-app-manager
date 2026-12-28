import assert from "node:assert/strict";
import http from "node:http";
import { describe, it } from "node:test";
import { hashPassword, hashToken } from "../src/auth/crypto.ts";
import { createRequestHandler } from "../src/http/server.ts";
import { createManager } from "../src/manager.ts";
import fs from "node:fs";
import path from "node:path";
import { tempDir } from "./helpers.ts";

async function withServer(secure: boolean, fn: (base: string, manager: ReturnType<typeof createManager>) => Promise<void>) {
  const dataDir = tempDir("sham-route-");
  const repo = tempDir("sham-repo-");
  fs.writeFileSync(path.join(repo, ".env"), `HOST=127.0.0.1\nDATA_DIR=${dataDir}\nHTTPS_PORT=18787\nHTTP_PORT=18788\n`);
  const manager = createManager(repo);
  const hashed = await hashPassword("password1");
  manager.store.saveAuth({
    passwordHash: hashed.hash,
    passwordSalt: hashed.salt,
    apiTokenHash: hashToken("secret-token"),
    sessionSecret: "x",
  });
  const server = http.createServer(createRequestHandler(manager, { secure }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  try {
    await fn(`http://127.0.0.1:${port}`, manager);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

describe("http routing", () => {
  it("serves help, cert route, and PWA assets without login", async () => {
    await withServer(false, async (base) => {
      const help = await fetch(`${base}/help`);
      assert.equal(help.status, 200);
      assert.match(await help.text(), /Certificate trust/);
      const manifest = await fetch(`${base}/manifest.webmanifest`);
      assert.equal(manifest.status, 200);
      const sw = await fetch(`${base}/sw.js`);
      assert.equal(sw.status, 200);
    });
  });

  it("rejects mutating actions without auth", async () => {
    await withServer(false, async (base) => {
      const response = await fetch(`${base}/apps/new`, { method: "POST", body: "name=x", redirect: "manual" });
      assert.equal(response.status, 302);
      assert.equal(response.headers.get("location"), "/login");
    });
  });

  it("rejects MCP without a token", async () => {
    await withServer(true, async (base) => {
      const response = await fetch(`${base}/mcp`, { method: "POST", body: "{}" });
      assert.equal(response.status, 401);
    });
  });

  it("rejects folder browsing without login", async () => {
    await withServer(false, async (base) => {
      const response = await fetch(`${base}/api/browse-folder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csrf: "x" }),
      });
      assert.equal(response.status, 401);
    });
  });

  it("shows a Browse button on the add app form after login", async () => {
    await withServer(false, async (base) => {
      const loginPage = await fetch(`${base}/login`);
      const cookie = loginPage.headers.get("set-cookie") || "";
      const html = await loginPage.text();
      const csrf = html.match(/name="csrf" value="([^"]+)"/)?.[1] || "";
      const login = await fetch(`${base}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
        body: `csrf=${encodeURIComponent(csrf)}&password=password1`,
        redirect: "manual",
      });
      const sessionCookie = login.headers.get("set-cookie") || cookie;
      const form = await fetch(`${base}/apps/new`, { headers: { cookie: sessionCookie } });
      assert.equal(form.status, 200);
      const page = await form.text();
      assert.match(page, /id="browse-folder"/);
      assert.match(page, />Browse</);
    });
  });
});
