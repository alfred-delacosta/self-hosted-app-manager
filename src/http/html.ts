import type { ActivityEntry, AppView, GlobalSettings, RuntimeConfig } from "../types.js";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface PageOptions {
  title: string;
  body: string;
  csrf?: string;
  authed?: boolean;
  current?: string;
  httpFallback?: boolean;
  flash?: string;
  error?: string;
}

export function layout(options: PageOptions): string {
  const nav = options.authed
    ? `<nav class="bottom-nav" aria-label="Primary">
        ${navLink("/", "Apps", options.current === "apps")}
        ${navLink("/apps/new", "Add", options.current === "add")}
        ${navLink("/activity", "Activity", options.current === "activity")}
        ${navLink("/settings", "Settings", options.current === "settings")}
      </nav>
      <nav class="side-nav" aria-label="Primary">
        <p class="brand">App Manager</p>
        ${navLink("/", "Apps", options.current === "apps")}
        ${navLink("/apps/new", "Add app", options.current === "add")}
        ${navLink("/activity", "Activity", options.current === "activity")}
        ${navLink("/settings", "Settings", options.current === "settings")}
        ${navLink("/help", "Help", options.current === "help")}
      </nav>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#00818a">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="mobile-web-app-capable" content="yes">
  <title>${escapeHtml(options.title)} · App Manager</title>
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="apple-touch-icon" href="/icons/icon-192.png">
  <link rel="icon" href="/icons/icon-192.png">
  <link rel="stylesheet" href="/css/app.css?v=3">
  <script>
    (function () {
      try {
        var pref = localStorage.getItem("theme") || "system";
        if (pref === "light" || pref === "dark") document.documentElement.setAttribute("data-theme", pref);
        else document.documentElement.removeAttribute("data-theme");
        document.documentElement.setAttribute("data-theme-pref", pref);
      } catch (e) {}
    })();
  </script>
</head>
<body class="${options.authed ? "authed" : "guest"}">
  <a class="skip-link" href="#main">Skip to content</a>
  ${options.httpFallback ? `<div class="banner" role="status">You are on HTTP. Install and offline PWA features need HTTPS after you trust the certificate. <a href="/help">Open trust steps</a></div>` : ""}
  <header class="top-bar">
    <p class="brand">App Manager</p>
    <div class="top-actions">
      <label class="theme-label" for="theme-select">Theme</label>
      <select id="theme-select" aria-label="Theme">
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
      ${options.authed ? `<form method="post" action="/logout"><input type="hidden" name="csrf" value="${escapeHtml(options.csrf || "")}"><button class="btn btn-ghost" type="submit">Log out</button></form>` : ""}
    </div>
  </header>
  ${nav}
  <main id="main" class="main">
    ${options.flash ? `<p class="flash" role="status">${escapeHtml(options.flash)}</p>` : ""}
    ${options.error ? `<p class="error" role="alert">${escapeHtml(options.error)}</p>` : ""}
    ${options.body}
  </main>
  <footer class="footer">Copyright (c) <span id="year"></span> Advanced Software and AI Solutions LLC</footer>
  <script src="/js/app.js?v=3" defer></script>
</body>
</html>`;
}

function navLink(href: string, label: string, current: boolean): string {
  return `<a href="${href}" ${current ? 'aria-current="page"' : ""}>${label}</a>`;
}

export function loginPage(csrf: string, error?: string): string {
  return layout({
    title: "Log in",
    csrf,
    error,
    body: `<section class="card narrow">
      <h1>Log in</h1>
      <p class="muted">Enter the manager password to control apps on this machine.</p>
      <form method="post" action="/login" class="stack">
        <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required>
        <button class="btn btn-primary" type="submit">Log in</button>
      </form>
    </section>`,
  });
}

export function setupPage(csrf: string, error?: string): string {
  return layout({
    title: "First run setup",
    csrf,
    error,
    body: `<section class="card narrow">
      <h1>Set up the manager</h1>
      <p class="muted">Choose a password for the web UI. You will also get an MCP API token after setup.</p>
      <form method="post" action="/setup" class="stack">
        <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="new-password" minlength="8" required>
        <label for="confirm">Confirm password</label>
        <input id="confirm" name="confirm" type="password" autocomplete="new-password" minlength="8" required>
        <button class="btn btn-primary" type="submit">Save password</button>
      </form>
    </section>`,
  });
}

export function tokenPage(token: string, csrf: string): string {
  return layout({
    title: "API token",
    authed: true,
    csrf,
    current: "settings",
    body: `<section class="card">
      <h1>MCP API token</h1>
      <p>Copy this token now. It is shown only once.</p>
      <pre class="token">${escapeHtml(token)}</pre>
      <p><a class="btn btn-primary" href="/">Go to apps</a></p>
    </section>`,
  });
}

export function dashboardPage(apps: AppView[], csrf: string, flash?: string): string {
  const cards = apps.length
    ? apps.map((app) => appCard(app, csrf)).join("")
    : `<section class="card empty"><h2>No apps yet</h2><p>Add a folder and a start command to begin.</p><p><a class="btn btn-primary" href="/apps/new">Add app</a></p></section>`;
  return layout({
    title: "Apps",
    authed: true,
    csrf,
    current: "apps",
    flash,
    body: `<div class="page-head"><h1>Apps</h1><a class="btn btn-primary desktop-only" href="/apps/new">Add app</a></div>
      <div class="app-grid">${cards}</div>`,
  });
}

function statusLabel(status: AppView["status"]): string {
  if (status === "running") return "Running";
  if (status === "unhealthy") return "Unhealthy";
  if (status === "starting") return "Starting";
  if (status === "stopping") return "Stopping";
  return "Stopped";
}

function appCard(app: AppView, csrf: string): string {
  return `<article class="card app-card">
    <div class="app-card-head">
      <h2><a href="/apps/${escapeHtml(app.id)}">${escapeHtml(app.name)}</a></h2>
      <p class="status status-${app.status}"><span class="status-text">${statusLabel(app.status)}</span></p>
    </div>
    <p class="muted">${escapeHtml(app.startCommand)}</p>
    <div class="actions">
      ${actionForm(`/apps/${app.id}/start`, "Start", csrf, "btn-primary", app.status === "running")}
      ${actionForm(`/apps/${app.id}/stop`, "Stop", csrf, "btn-danger", app.status === "stopped", true)}
      ${actionForm(`/apps/${app.id}/restart`, "Restart", csrf, "btn-restart", false, true)}
    </div>
  </article>`;
}

function actionForm(action: string, label: string, csrf: string, klass: string, disabled = false, confirm = false): string {
  return `<form method="post" action="${action}" ${confirm ? `data-confirm="${label} this app?"` : ""}>
    <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
    <button class="btn ${klass}" type="submit" ${disabled ? "disabled" : ""}>${label}</button>
  </form>`;
}

export function appFormPage(opts: {
  csrf: string;
  action: string;
  title: string;
  values?: Partial<AppView> & { envText?: string; scheduleDays?: string };
  error?: string;
}): string {
  const v = opts.values || {};
  const days = v.schedule?.days || [0, 1, 2, 3, 4, 5, 6];
  const dayBoxes = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
    .map((label, i) => `<label class="check"><input type="checkbox" name="scheduleDays" value="${i}" ${days.includes(i) ? "checked" : ""}> ${label}</label>`)
    .join("");
  return layout({
    title: opts.title,
    authed: true,
    csrf: opts.csrf,
    current: "add",
    error: opts.error,
    body: `<section class="card">
      <h1>${escapeHtml(opts.title)}</h1>
      <form method="post" action="${opts.action}" class="stack">
        <input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">
        <label for="name">Name</label>
        <input id="name" name="name" required value="${escapeHtml(v.name || "")}">
        <label for="cwd">Folder</label>
        <div class="folder-row">
          <input id="cwd" name="cwd" required value="${escapeHtml(v.cwd || "")}" autocomplete="off">
          <button class="btn btn-ghost" type="button" id="browse-folder">Browse</button>
        </div>
        <p class="muted" id="browse-status" role="status" hidden></p>
        <label for="startCommand">Start command</label>
        <input id="startCommand" name="startCommand" required value="${escapeHtml(v.startCommand || "")}" placeholder="npm run start">
        <label class="check"><input type="checkbox" name="autoStart" value="1" ${v.autoStart ? "checked" : ""}> Start when the manager starts</label>
        <label for="healthPort">Health check port (optional)</label>
        <input id="healthPort" name="healthPort" inputmode="numeric" value="${v.health?.port ?? ""}">
        <label for="healthUrl">Health check URL (optional)</label>
        <input id="healthUrl" name="healthUrl" type="url" value="${escapeHtml(v.health?.url || "")}">
        <fieldset class="schedule-fields">
          <legend>Custom schedule</legend>
          <p class="muted">If this is on, it replaces the global interval for this app.</p>
          <label class="check"><input type="checkbox" name="scheduleEnabled" value="1" ${v.schedule?.enabled ? "checked" : ""}> Enable custom schedule</label>
          <div class="schedule-time">
            <label for="scheduleTime">Time</label>
            <input id="scheduleTime" name="scheduleTime" type="time" value="${escapeHtml(v.schedule?.time || "09:00")}">
          </div>
          <div class="day-row">${dayBoxes}</div>
        </fieldset>
        <label class="check"><input type="checkbox" name="useGlobalInterval" value="1" ${v.useGlobalInterval ? "checked" : ""}> Use the global check interval when no custom schedule is enabled</label>
        <label for="envText">Environment variables (optional, one KEY=VALUE per line)</label>
        <textarea id="envText" name="envText" rows="4">${escapeHtml(v.envText || "")}</textarea>
        <label for="logRetentionDays">Log retention (days)</label>
        <input id="logRetentionDays" name="logRetentionDays" inputmode="numeric" value="${v.logRetentionDays ?? 7}">
        <button class="btn btn-primary" type="submit">Save app</button>
      </form>
    </section>`,
  });
}

export function appDetailPage(app: AppView, logs: string, csrf: string, flash?: string): string {
  return layout({
    title: app.name,
    authed: true,
    csrf,
    current: "apps",
    flash,
    body: `<section class="card">
      <div class="page-head">
        <h1>${escapeHtml(app.name)}</h1>
        <p class="status status-${app.status}"><span class="status-text">${statusLabel(app.status)}</span></p>
      </div>
      <p class="muted">${escapeHtml(app.cwd)}</p>
      <p><code>${escapeHtml(app.startCommand)}</code></p>
      <div class="actions">
        ${actionForm(`/apps/${app.id}/start`, "Start", csrf, "btn-primary", app.status === "running")}
        ${actionForm(`/apps/${app.id}/stop`, "Stop", csrf, "btn-danger", app.status === "stopped", true)}
        ${actionForm(`/apps/${app.id}/restart`, "Restart", csrf, "btn-restart", false, true)}
        <a class="btn btn-edit" href="/apps/${app.id}/edit">Edit</a>
      </div>
      <form class="delete-form" method="post" action="/apps/${app.id}/delete" data-confirm="Delete this app from the manager?">
        <input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
        <button class="btn btn-delete" type="submit">Delete app</button>
      </form>
    </section>
    <section class="card">
      <h2>Logs</h2>
      <pre class="logs" id="logs" data-app="${escapeHtml(app.id)}">${escapeHtml(logs || "No logs yet.")}</pre>
    </section>`,
  });
}

export function activityPage(entries: ActivityEntry[], csrf: string): string {
  const rows = entries.length
    ? entries
        .map(
          (entry) => `<tr><td>${escapeHtml(entry.at)}</td><td>${escapeHtml(entry.actor)}</td><td>${escapeHtml(entry.action)}</td><td>${escapeHtml(entry.detail || entry.appId || "")}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="4">No activity yet.</td></tr>`;
  return layout({
    title: "Activity",
    authed: true,
    csrf,
    current: "activity",
    body: `<section class="card"><h1>Activity</h1>
      <div class="table-wrap"><table><thead><tr><th>When</th><th>Source</th><th>Action</th><th>Detail</th></tr></thead><tbody>${rows}</tbody></table></div>
    </section>`,
  });
}

export function settingsPage(opts: {
  csrf: string;
  config: RuntimeConfig;
  settings: GlobalSettings;
  urls: { https: string[]; http: string[] };
  flash?: string;
  error?: string;
}): string {
  return layout({
    title: "Settings",
    authed: true,
    csrf: opts.csrf,
    current: "settings",
    flash: opts.flash,
    error: opts.error,
    body: `<section class="card">
      <h1>Settings</h1>
      <p>Bind host: <code>${escapeHtml(opts.config.host)}</code></p>
      <p>HTTPS port: <code>${opts.config.httpsPort}</code>. HTTP fallback port: <code>${opts.config.httpPort}</code>.</p>
      <p>Change HOST and ports in the repo <code>.env</code> file, then restart the manager.</p>
      <h2>LAN URLs</h2>
      <ul>${opts.urls.https.map((url) => `<li><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></li>`).join("")}</ul>
      <h2>HTTP fallback URLs</h2>
      <ul>${opts.urls.http.map((url) => `<li><a href="${escapeHtml(url)}">${escapeHtml(url)}</a></li>`).join("")}</ul>
      <p><a class="btn btn-ghost" href="/certs/manager.cer">Download certificate</a></p>
    </section>
    <section class="card">
      <h2>Global check interval</h2>
      <form method="post" action="/settings/schedule" class="stack">
        <input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">
        <label for="checkIntervalMinutes">Check every (minutes)</label>
        <input id="checkIntervalMinutes" name="checkIntervalMinutes" inputmode="numeric" value="${opts.settings.checkIntervalMinutes}">
        <label class="check"><input type="checkbox" name="applyIntervalToAll" value="1" ${opts.settings.applyIntervalToAll ? "checked" : ""}> Apply interval to all apps without a custom schedule</label>
        <button class="btn btn-primary" type="submit">Save schedule settings</button>
      </form>
    </section>
    <section class="card">
      <h2>Password</h2>
      <form method="post" action="/settings/password" class="stack">
        <input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">
        <label for="currentPassword">Current password</label>
        <input id="currentPassword" name="currentPassword" type="password" required>
        <label for="newPassword">New password</label>
        <input id="newPassword" name="newPassword" type="password" minlength="8" required>
        <button class="btn btn-primary" type="submit">Change password</button>
      </form>
    </section>
    <section class="card">
      <h2>MCP token</h2>
      <form method="post" action="/settings/token" data-confirm="Rotate the API token? Agents will need the new token.">
        <input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">
        <button class="btn btn-ghost" type="submit">Rotate API token</button>
      </form>
    </section>
    <section class="card">
      <h2>Export and import</h2>
      <p><a class="btn btn-ghost" href="/settings/export">Export app definitions</a></p>
      <form method="post" action="/settings/import" class="stack">
        <input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">
        <label for="payload">Import JSON</label>
        <textarea id="payload" name="payload" rows="6"></textarea>
        <button class="btn btn-primary" type="submit">Import</button>
      </form>
    </section>
    <section class="card">
      <h2>Certificate</h2>
      <form method="post" action="/settings/regen-cert" data-confirm="Regenerate the local certificate? You will need to trust it again on each device.">
        <input type="hidden" name="csrf" value="${escapeHtml(opts.csrf)}">
        <button class="btn btn-ghost" type="submit">Regenerate certificate</button>
      </form>
    </section>`,
  });
}

export function helpPage(csrf: string | undefined, authed: boolean): string {
  return layout({
    title: "Help",
    authed,
    csrf,
    current: "help",
    body: `<section class="card">
      <h1>Certificate trust and PWA install</h1>
      <p>Open an HTTP fallback URL first, download the certificate, trust it, then use the HTTPS URL.</p>
      <p><a class="btn btn-primary" href="/certs/manager.cer">Download certificate</a></p>
      <h2>iPhone</h2>
      <ol>
        <li>On the iPhone, open the HTTP URL and download the certificate.</li>
        <li>Install the profile in Settings.</li>
        <li>Go to Settings, General, About, Certificate Trust Settings and enable full trust for the manager certificate.</li>
        <li>Open the HTTPS URL in Safari, tap Share, then Add to Home Screen.</li>
      </ol>
      <h2>Android</h2>
      <ol>
        <li>Download the certificate from the HTTP URL.</li>
        <li>Install it as a CA or user certificate in system security settings.</li>
        <li>Open the HTTPS URL in Chrome and choose Install app.</li>
      </ol>
      <h2>Windows PC</h2>
      <ol>
        <li>Download the certificate.</li>
        <li>Open it, install it into Trusted Root Certification Authorities for the current user or local machine.</li>
        <li>Open the HTTPS URL in Edge or Chrome and install the app.</li>
      </ol>
      <h2>What works on HTTP</h2>
      <p>You can log in, start and stop apps, and download the certificate. Service worker install and offline shell need HTTPS.</p>
    </section>`,
  });
}

export function offlinePage(): string {
  return layout({
    title: "Offline",
    body: `<section class="card narrow"><h1>Manager unreachable</h1><p>This device cannot reach the app manager on the LAN. Reconnect to the same network and try again.</p></section>`,
  });
}
