import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";
import { hashPassword, hashToken, randomToken, verifyPassword } from "../auth/crypto.js";
import { parseCookies, serializeCookie } from "./cookies.js";
import { parseForm, parseJson, readBody } from "./body.js";
import {
  activityPage,
  appDetailPage,
  appFormPage,
  dashboardPage,
  helpPage,
  loginPage,
  offlinePage,
  settingsPage,
  setupPage,
  tokenPage,
} from "./html.js";
import { appViews, clientKey, publicUrls, siteInfo, type Manager } from "../manager.js";
import { ICON_TYPES, iconFileError, validateAppInput } from "../validate.js";
import { handleMcpHttp } from "../mcp/server.js";
import {
  getAppLogsTool,
  getAppTool,
  listAppsTool,
  requireApiToken,
  restartAppTool,
  startAppTool,
  stopAppTool,
} from "../mcp/tools.js";
import { publicCertPath, regenerateCertificates, type TlsMaterial } from "../tls/certs.js";
import { browseForFolder, browseForIcon } from "../fs/browse.js";
import type { SessionRecord } from "../types.js";

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../public");

const MIME: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".cer": "application/pkix-cert",
  ".pem": "application/x-pem-file",
};

export function createRequestHandler(manager: Manager, tls: { secure: boolean }) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      await route(manager, req, res, tls.secure);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Server error";
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(message);
      }
    }
  };
}

async function route(manager: Manager, req: IncomingMessage, res: ServerResponse, secure: boolean): Promise<void> {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const cookies = parseCookies(req.headers.cookie);
  const session = manager.sessions.get(cookies.sham_session);
  const authed = Boolean(session);
  const setupNeeded = !manager.store.getAuth();

  if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) {
    await handleMcpHttp(manager, req, res);
    return;
  }

  if (url.pathname.startsWith("/api/mcp/")) {
    await handleMcpApi(manager, req, res, url);
    return;
  }

  if (url.pathname.startsWith("/css/") || url.pathname.startsWith("/js/") || url.pathname.startsWith("/icons/") || url.pathname === "/favicon.ico" || url.pathname === "/manifest.webmanifest" || url.pathname === "/sw.js") {
    servePublic(url.pathname, res);
    return;
  }

  if (url.pathname === "/certs/manager.cer" || url.pathname === "/certs/manager.pem") {
    const cert = publicCertPath(manager.paths);
    if (!cert) {
      res.writeHead(404).end("Certificate not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": "application/pkix-cert",
      "Content-Disposition": "attachment; filename=manager.cer",
    });
    res.end(fs.readFileSync(cert));
    return;
  }

  if (url.pathname === "/offline") {
    html(res, offlinePage());
    return;
  }

  if (url.pathname === "/help") {
    html(res, helpPage(session?.csrf, authed), secure);
    return;
  }

  if (setupNeeded && url.pathname !== "/setup") {
    redirect(res, "/setup");
    return;
  }

  if (url.pathname === "/setup") {
    if (!setupNeeded) {
      redirect(res, authed ? "/" : "/login");
      return;
    }
    if (req.method === "GET") {
      const boot = session || manager.sessions.create();
      if (!session) setSession(res, boot, secure);
      html(res, setupPage(boot.csrf), secure);
      return;
    }
    if (req.method === "POST") {
      const form = parseForm(await readBody(req));
      if (!manager.sessions.csrfOk(session, formValue(form, "csrf"))) return forbidden(res);
      const passwordValue = formValue(form, "password");
      if (passwordValue.length < 8 || passwordValue !== formValue(form, "confirm")) {
        html(res, setupPage(session?.csrf || "", "Passwords must match and be at least 8 characters."), secure);
        return;
      }
      const password = await hashPassword(passwordValue);
      const token = randomToken();
      manager.store.saveAuth({
        passwordHash: password.hash,
        passwordSalt: password.salt,
        apiTokenHash: hashToken(token),
        sessionSecret: randomToken(),
      });
      const next = manager.sessions.create();
      setSession(res, next, secure);
      manager.activity.append("ui", "setup");
      html(res, tokenPage(token, next.csrf), secure);
      return;
    }
  }

  if (url.pathname === "/login") {
    if (req.method === "GET") {
      const boot = session || manager.sessions.create();
      if (!session) setSession(res, boot, secure);
      html(res, loginPage(boot.csrf), secure);
      return;
    }
    if (req.method === "POST") {
      const form = parseForm(await readBody(req));
      if (!manager.sessions.csrfOk(session, formValue(form, "csrf"))) return forbidden(res);
      const key = clientKey(req);
      if (manager.limiter.tooMany(key)) {
        html(res, loginPage(session?.csrf || "", "Too many login attempts. Try again later."), secure);
        return;
      }
      const auth = manager.store.getAuth();
      const ok = auth ? await verifyPassword(formValue(form, "password"), auth.passwordHash, auth.passwordSalt) : false;
      if (!ok) {
        manager.limiter.fail(key);
        html(res, loginPage(session?.csrf || "", "Password is incorrect."), secure);
        return;
      }
      manager.limiter.succeed(key);
      const next = manager.sessions.create();
      setSession(res, next, secure);
      redirect(res, "/");
      return;
    }
  }

  if (!authed) {
    if (url.pathname.startsWith("/api/")) {
      json(res, 401, { error: "Login required" });
      return;
    }
    redirect(res, "/login");
    return;
  }

  if (url.pathname === "/logout" && req.method === "POST") {
    const form = parseForm(await readBody(req));
    if (!manager.sessions.csrfOk(session, formValue(form, "csrf"))) return forbidden(res);
    manager.sessions.destroy(session?.id);
    res.writeHead(302, {
      Location: "/login",
      "Set-Cookie": serializeCookie("sham_session", "", { clear: true, secure }),
    });
    res.end();
    return;
  }

  if (url.pathname === "/" && req.method === "GET") {
    html(res, dashboardPage(await appViews(manager), session!.csrf, flash(url)), secure);
    return;
  }

  if (url.pathname === "/apps/new" && req.method === "GET") {
    html(res, appFormPage({ csrf: session!.csrf, action: "/apps/new", title: "Add app" }), secure);
    return;
  }

  if (url.pathname === "/apps/new" && req.method === "POST") {
    const form = await readForm(req, session, res);
    if (!form) return;
    const parsed = validateAppInput(formToInput(form));
    if (!parsed.ok || !parsed.value) {
      html(res, appFormPage({ csrf: session!.csrf, action: "/apps/new", title: "Add app", error: parsed.errors.join(" ") }), secure);
      return;
    }
    const app = manager.store.createApp(parsed.value);
    manager.activity.append("ui", "create", app.id, app.name);
    redirect(res, `/apps/${app.id}`);
    return;
  }

  const appMatch = url.pathname.match(/^\/apps\/([^/]+)(?:\/(edit|start|stop|restart|delete|icon))?$/);
  if (appMatch) {
    const app = manager.store.getApp(appMatch[1]);
    if (!app) {
      res.writeHead(404).end("App not found");
      return;
    }
    const action = appMatch[2];
    if (!action && req.method === "GET") {
      const view = (await appViews(manager)).find((item) => item.id === app.id)!;
      const site = siteInfo(manager, app, req.headers.host);
      html(res, appDetailPage(view, manager.supervisor.readLogs(app.id), session!.csrf, site, flash(url)), secure);
      return;
    }
    if (action === "icon" && req.method === "GET") {
      serveAppIcon(app.iconPath, res);
      return;
    }
    if (action === "edit" && req.method === "GET") {
      const { detectedUrl } = siteInfo(manager, app, req.headers.host);
      html(
        res,
        appFormPage({
          csrf: session!.csrf,
          action: `/apps/${app.id}/edit`,
          title: `Edit ${app.name}`,
          values: { ...app, detectedUrl, envText: Object.entries(app.env).map(([k, v]) => `${k}=${v}`).join("\n") },
        }),
        secure,
      );
      return;
    }
    if (req.method === "POST") {
      const form = await readForm(req, session, res);
      if (!form) return;
      if (action === "edit") {
        const parsed = validateAppInput(formToInput(form));
        if (!parsed.ok || !parsed.value) {
          html(res, appFormPage({ csrf: session!.csrf, action: `/apps/${app.id}/edit`, title: `Edit ${app.name}`, error: parsed.errors.join(" ") }), secure);
          return;
        }
        manager.store.updateApp(app.id, parsed.value);
        manager.activity.append("ui", "update", app.id, app.name);
        redirect(res, `/apps/${app.id}`);
        return;
      }
      if (action === "start") {
        await manager.supervisor.start(app);
        manager.activity.append("ui", "start", app.id, app.name);
        redirect(res, `/apps/${app.id}`);
        return;
      }
      if (action === "stop") {
        await manager.supervisor.stop(app);
        manager.activity.append("ui", "stop", app.id, app.name);
        redirect(res, `/apps/${app.id}`);
        return;
      }
      if (action === "restart") {
        await manager.supervisor.restart(app);
        manager.activity.append("ui", "restart", app.id, app.name);
        redirect(res, `/apps/${app.id}`);
        return;
      }
      if (action === "delete") {
        if (formValue(form, "confirm") !== "delete") {
          redirect(res, `/apps/${app.id}`);
          return;
        }
        await manager.supervisor.stop(app);
        manager.store.deleteApp(app.id);
        manager.activity.append("ui", "delete", app.id, app.name);
        redirect(res, "/");
        return;
      }
    }
  }

  if (url.pathname === "/activity") {
    html(res, activityPage(manager.activity.list(), session!.csrf), secure);
    return;
  }

  if (url.pathname === "/settings" && req.method === "GET") {
    html(
      res,
      settingsPage({
        csrf: session!.csrf,
        config: manager.config,
        settings: manager.store.getSettings(),
        urls: publicUrls(manager),
        flash: flash(url),
      }),
      secure,
    );
    return;
  }

  if (url.pathname === "/settings/schedule" && req.method === "POST") {
    const form = await readForm(req, session, res);
    if (!form) return;
    const minutes = Number(formValue(form, "checkIntervalMinutes"));
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      html(
        res,
        settingsPage({
          csrf: session!.csrf,
          config: manager.config,
          settings: manager.store.getSettings(),
          urls: publicUrls(manager),
          error: "Interval must be from 1 to 1440 minutes.",
        }),
        secure,
      );
      return;
    }
    manager.store.saveSettings({
      checkIntervalMinutes: minutes,
      applyIntervalToAll: formValue(form, "applyIntervalToAll") === "1",
    });
    manager.activity.append("ui", "settings-schedule");
    redirect(res, "/settings?flash=Schedule%20settings%20saved");
    return;
  }

  if (url.pathname === "/settings/password" && req.method === "POST") {
    const form = await readForm(req, session, res);
    if (!form) return;
    const auth = manager.store.getAuth()!;
    const ok = await verifyPassword(formValue(form, "currentPassword"), auth.passwordHash, auth.passwordSalt);
    const newPassword = formValue(form, "newPassword");
    if (!ok || newPassword.length < 8) {
      redirect(res, "/settings?flash=Password%20change%20failed");
      return;
    }
    const next = await hashPassword(newPassword);
    manager.store.saveAuth({ ...auth, passwordHash: next.hash, passwordSalt: next.salt });
    manager.activity.append("ui", "password-change");
    redirect(res, "/settings?flash=Password%20updated");
    return;
  }

  if (url.pathname === "/settings/token" && req.method === "POST") {
    const form = await readForm(req, session, res);
    if (!form) return;
    const token = randomToken();
    const auth = manager.store.getAuth()!;
    manager.store.saveAuth({ ...auth, apiTokenHash: hashToken(token) });
    manager.activity.append("ui", "token-rotate");
    html(res, tokenPage(token, session!.csrf), secure);
    return;
  }

  if (url.pathname === "/settings/export") {
    json(res, 200, manager.store.exportApps());
    return;
  }

  if (url.pathname === "/settings/import" && req.method === "POST") {
    const form = await readForm(req, session, res);
    if (!form) return;
    try {
      manager.store.importApps(JSON.parse(formValue(form, "payload") || "{}"));
      manager.activity.append("ui", "import");
      redirect(res, "/settings?flash=Import%20complete");
    } catch {
      redirect(res, "/settings?flash=Import%20failed");
    }
    return;
  }

  if (url.pathname === "/settings/regen-cert" && req.method === "POST") {
    const form = await readForm(req, session, res);
    if (!form) return;
    regenerateCertificates(manager.paths);
    manager.activity.append("ui", "regen-cert");
    redirect(res, "/settings?flash=Certificate%20regenerated.%20Restart%20the%20manager%20to%20load%20it.");
    return;
  }

  if (url.pathname === "/api/apps" && req.method === "GET") {
    json(res, 200, await appViews(manager));
    return;
  }

  if ((url.pathname === "/api/browse-folder" || url.pathname === "/api/browse-icon") && req.method === "POST") {
    const payload = parseJson(await readBody(req));
    const csrf = payload && typeof payload === "object" && "csrf" in payload ? String((payload as { csrf?: unknown }).csrf || "") : "";
    if (!manager.sessions.csrfOk(session, csrf)) {
      json(res, 403, { error: "Invalid security token" });
      return;
    }
    const result = url.pathname === "/api/browse-icon" ? await browseForIcon() : await browseForFolder();
    if (result.error) {
      json(res, 500, { error: result.error });
      return;
    }
    json(res, 200, result);
    return;
  }

  const logMatch = url.pathname.match(/^\/api\/apps\/([^/]+)\/logs$/);
  if (logMatch && req.method === "GET") {
    json(res, 200, { logs: manager.supervisor.readLogs(logMatch[1]) });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
}

function formToInput(form: Record<string, string | string[]>) {
  const days = form.scheduleDays;
  return {
    name: formValue(form, "name"),
    cwd: formValue(form, "cwd"),
    iconPath: formValue(form, "iconPath"),
    siteUrl: formValue(form, "siteUrl"),
    startCommand: formValue(form, "startCommand"),
    autoStart: formValue(form, "autoStart") === "1",
    healthPort: formValue(form, "healthPort"),
    healthUrl: formValue(form, "healthUrl"),
    scheduleEnabled: formValue(form, "scheduleEnabled") === "1",
    scheduleTime: formValue(form, "scheduleTime"),
    scheduleDays: Array.isArray(days) ? days.map(Number) : days ? [Number(days)] : [],
    useGlobalInterval: formValue(form, "useGlobalInterval") === "1",
    envText: formValue(form, "envText"),
    logRetentionDays: formValue(form, "logRetentionDays") || "7",
  };
}

async function handleMcpApi(
  manager: Manager,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  if (!requireApiToken(manager, req.headers.authorization)) {
    json(res, 401, { error: "API token required" });
    return;
  }
  try {
    if (url.pathname === "/api/mcp/list" && req.method === "GET") {
      json(res, 200, await listAppsTool(manager));
      return;
    }
    if (url.pathname === "/api/mcp/get" && req.method === "GET") {
      json(res, 200, await getAppTool(manager, url.searchParams.get("id") || ""));
      return;
    }
    if (url.pathname === "/api/mcp/logs" && req.method === "GET") {
      json(res, 200, await getAppLogsTool(manager, url.searchParams.get("id") || ""));
      return;
    }
    const body = req.method === "POST" ? ((parseJson(await readBody(req)) as { id?: string }) || {}) : {};
    if (url.pathname === "/api/mcp/start" && req.method === "POST") {
      json(res, 200, await startAppTool(manager, body.id || ""));
      return;
    }
    if (url.pathname === "/api/mcp/stop" && req.method === "POST") {
      json(res, 200, await stopAppTool(manager, body.id || ""));
      return;
    }
    if (url.pathname === "/api/mcp/restart" && req.method === "POST") {
      json(res, 200, await restartAppTool(manager, body.id || ""));
      return;
    }
    json(res, 404, { error: "Not found" });
  } catch (error) {
    json(res, 400, { error: error instanceof Error ? error.message : "MCP API error" });
  }
}

function formValue(form: Record<string, string | string[]>, key: string): string {
  const value = form[key];
  return Array.isArray(value) ? value[0] || "" : value || "";
}

async function readForm(
  req: IncomingMessage,
  session: SessionRecord | undefined,
  res: ServerResponse,
): Promise<Record<string, string | string[]> | undefined> {
  const raw = await readBody(req);
  const contentType = req.headers["content-type"] || "";
  const form = contentType.includes("application/json")
    ? (parseJson(raw) as Record<string, string | string[]>)
    : parseForm(raw);
  if (!session || formValue(form, "csrf") !== session.csrf) {
    forbidden(res);
    return undefined;
  }
  return form;
}

function servePublic(urlPath: string, res: ServerResponse): void {
  const relative = urlPath.replace(/^\/+/, "");
  const file = path.normalize(path.join(PUBLIC_DIR, relative));
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end("Not found");
    return;
  }
  const ext = path.extname(file);
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  res.end(fs.readFileSync(file));
}

function serveAppIcon(iconPath: string | undefined, res: ServerResponse): void {
  if (!iconPath || iconFileError(iconPath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Icon not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": ICON_TYPES[path.extname(iconPath).toLowerCase()],
    "Cache-Control": "private, max-age=3600",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(fs.readFileSync(iconPath));
}

function html(res: ServerResponse, body: string, secure = false): void {
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    ...(secure ? {} : {}),
  });
  res.end(body);
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { Location: location });
  res.end();
}

function forbidden(res: ServerResponse): void {
  res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Invalid security token");
}

function setSession(res: ServerResponse, session: SessionRecord, secure: boolean): void {
  res.setHeader("Set-Cookie", serializeCookie("sham_session", session.id, { secure, maxAge: 7 * 24 * 60 * 60 }));
}

function flash(url: URL): string | undefined {
  return url.searchParams.get("flash") || undefined;
}

export function listenHttp(manager: Manager, handler: http.RequestListener): Promise<http.Server> {
  return listenWithRetry((port) => {
    const server = http.createServer(handler);
    server.requestTimeout = 15 * 60 * 1000;
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, manager.config.host, () => resolve(server));
    });
  }, manager.config.httpPort);
}

export function listenHttps(manager: Manager, handler: http.RequestListener, tls: TlsMaterial): Promise<https.Server> {
  return listenWithRetry((port) => {
    const server = https.createServer(
      tls.pfx ? { pfx: tls.pfx, passphrase: tls.passphrase } : { key: tls.key, cert: tls.cert },
      handler,
    );
    server.requestTimeout = 15 * 60 * 1000;
    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, manager.config.host, () => resolve(server));
    });
  }, manager.config.httpsPort);
}

async function listenWithRetry<T>(factory: (port: number) => Promise<T>, startPort: number): Promise<T> {
  let port = startPort;
  for (let i = 0; i < 20; i += 1) {
    try {
      return await factory(port);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EADDRINUSE") throw error;
      port += 1;
    }
  }
  throw new Error(`No open port found starting at ${startPort}`);
}
