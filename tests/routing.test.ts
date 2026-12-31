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
      assert.match(await manifest.text(), /maskable-512\.png/);
      const sw = await fetch(`${base}/sw.js`);
      assert.equal(sw.status, 200);
      const favicon = await fetch(`${base}/favicon.ico`);
      assert.equal(favicon.status, 200);
      assert.equal(favicon.headers.get("content-type"), "image/x-icon");
      const maskable = await fetch(`${base}/icons/maskable-512.png`);
      assert.equal(maskable.status, 200);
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

  it("only deletes an app after confirmation and leaves its folder on disk", async () => {
    await withServer(false, async (base, manager) => {
      const appDir = tempDir("sham-app-");
      fs.writeFileSync(path.join(appDir, "keep.txt"), "keep");
      const app = manager.store.createApp({
        name: "Keep files",
        cwd: appDir,
        startCommand: "npm run start",
        autoStart: false,
        useGlobalInterval: false,
        env: {},
        logRetentionDays: 7,
      });
      const loginPage = await fetch(`${base}/login`);
      const cookie = loginPage.headers.get("set-cookie") || "";
      const csrf = (await loginPage.text()).match(/name="csrf" value="([^"]+)"/)?.[1] || "";
      const login = await fetch(`${base}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
        body: `csrf=${encodeURIComponent(csrf)}&password=password1`,
        redirect: "manual",
      });
      const sessionCookie = login.headers.get("set-cookie") || cookie;
      const detail = await (await fetch(`${base}/apps/${app.id}`, { headers: { cookie: sessionCookie } })).text();
      assert.match(detail, /id="delete-dialog"/);
      assert.match(detail, /Nothing is deleted from disk/);
      const sessionCsrf = detail.match(/name="csrf" value="([^"]+)"/)?.[1] || "";
      const post = (body: string) =>
        fetch(`${base}/apps/${app.id}/delete`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", cookie: sessionCookie },
          body,
          redirect: "manual",
        });

      const unconfirmed = await post(`csrf=${encodeURIComponent(sessionCsrf)}`);
      assert.equal(unconfirmed.headers.get("location"), `/apps/${app.id}`);
      assert.ok(manager.store.getApp(app.id));

      const confirmed = await post(`csrf=${encodeURIComponent(sessionCsrf)}&confirm=delete`);
      assert.equal(confirmed.headers.get("location"), "/");
      assert.equal(manager.store.getApp(app.id), undefined);
      assert.equal(fs.readFileSync(path.join(appDir, "keep.txt"), "utf8"), "keep");
    });
  });

  it("shows an Open site button from the logs and lets a manual URL override it", async () => {
    await withServer(false, async (base, manager) => {
      const app = manager.store.createApp({
        name: "Site app",
        cwd: tempDir("sham-app-"),
        startCommand: "npm run start",
        autoStart: false,
        useGlobalInterval: false,
        env: {},
        logRetentionDays: 7,
      });
      const logFile = manager.supervisor.logPath(app.id);
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, "[2026-12-28T04:00:00.000Z] start npm run start\nListening on http://0.0.0.0:4321\n");

      const loginPage = await fetch(`${base}/login`);
      const cookie = loginPage.headers.get("set-cookie") || "";
      const csrf = (await loginPage.text()).match(/name="csrf" value="([^"]+)"/)?.[1] || "";
      const login = await fetch(`${base}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
        body: `csrf=${encodeURIComponent(csrf)}&password=password1`,
        redirect: "manual",
      });
      const sessionCookie = login.headers.get("set-cookie") || cookie;

      const detected = await (await fetch(`${base}/apps/${app.id}`, { headers: { cookie: sessionCookie } })).text();
      assert.match(detected, /class="btn btn-site" href="http:\/\/127\.0\.0\.1:4321\/"/);
      assert.match(detected, /detected from logs/);
      assert.equal(manager.store.getApp(app.id)?.detectedUrl, "http://0.0.0.0:4321/");

      manager.store.updateApp(app.id, { ...manager.store.getApp(app.id)!, siteUrl: "http://10.0.0.9:8080/" });
      const manual = await (await fetch(`${base}/apps/${app.id}`, { headers: { cookie: sessionCookie } })).text();
      assert.match(manual, /class="btn btn-site" href="http:\/\/10\.0\.0\.9:8080\/"/);
      assert.match(manual, /set manually/);

      const edit = await (await fetch(`${base}/apps/${app.id}/edit`, { headers: { cookie: sessionCookie } })).text();
      assert.match(edit, /Detected from the logs: <code>http:\/\/0\.0\.0\.0:4321\/<\/code>/);
    });
  });

  it("serves the app icon only to logged-in users with locked-down headers", async () => {
    await withServer(false, async (base, manager) => {
      const iconFile = path.join(tempDir("sham-icon-"), "app.svg");
      fs.writeFileSync(iconFile, `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`);
      const app = manager.store.createApp({
        name: "With icon",
        cwd: tempDir("sham-app-"),
        iconPath: iconFile,
        startCommand: "npm run start",
        autoStart: false,
        useGlobalInterval: false,
        env: {},
        logRetentionDays: 7,
      });
      const anonymous = await fetch(`${base}/apps/${app.id}/icon`, { redirect: "manual" });
      assert.equal(anonymous.status, 302);

      const loginPage = await fetch(`${base}/login`);
      const cookie = loginPage.headers.get("set-cookie") || "";
      const csrf = (await loginPage.text()).match(/name="csrf" value="([^"]+)"/)?.[1] || "";
      const login = await fetch(`${base}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
        body: `csrf=${encodeURIComponent(csrf)}&password=password1`,
        redirect: "manual",
      });
      const sessionCookie = login.headers.get("set-cookie") || cookie;
      const response = await fetch(`${base}/apps/${app.id}/icon`, { headers: { cookie: sessionCookie } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/svg+xml");
      assert.match(response.headers.get("content-security-policy") || "", /sandbox/);
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");

      const detail = await (await fetch(`${base}/apps/${app.id}`, { headers: { cookie: sessionCookie } })).text();
      assert.match(detail, new RegExp(`<img class="app-icon" src="/apps/${app.id}/icon`));
      assert.match(detail, /class="status status-stopped"[^>]*>.*<span class="status-text">Stopped<\/span>/);
    });
  });
});
