# Self-Hosted App Manager

A Windows-first manager for self-hosted apps that live in different folders and start with different commands. Use the LAN web UI or MCP to start, stop, schedule, and inspect those apps.

## Requirements

- Node.js 20 or newer
- Windows for the boot installer (Linux notes are below)

## Setup

```powershell
copy .env.example .env
npm ci
npm run build
npm start
```

For local development:

```powershell
npm run dev
```

On first visit, set a UI password. The manager then shows an MCP API token once. Store that token somewhere safe.

## HOST and ports

Edit `.env` in the repository root:

```
HOST=0.0.0.0
PORT=8787
HTTPS_PORT=8787
HTTP_PORT=8788
DATA_DIR=
```

- `HOST` is the bind address. `0.0.0.0` makes the UI reachable on your LAN.
- `PORT` is an alias for `HTTPS_PORT`.
- `HTTP_PORT` is the fallback listener used before a phone trusts the local certificate.
- `DATA_DIR` is optional. If empty, data is stored in `./data`.

Restart the manager after changing `.env`.

## HTTPS, certificates, and the PWA

The daily URL is HTTPS. Phones will not treat `http://192.168.x.x` as a secure context, so PWA install needs HTTPS after the local certificate is trusted.

1. Open an HTTP fallback URL, for example `http://<lan-ip>:8788/help`.
2. Download the certificate.
3. Trust it on the device.
4. Open the HTTPS URL and install the app.

### iPhone

1. Download the certificate from the HTTP help page.
2. Install the profile in Settings.
3. Open Settings, General, About, Certificate Trust Settings and enable full trust.
4. Open the HTTPS URL in Safari, tap Share, then Add to Home Screen.

### Android

1. Download the certificate.
2. Install it as a CA or user certificate.
3. Open the HTTPS URL in Chrome and choose Install app.

### Windows PC

1. Download the certificate.
2. Install it into Trusted Root Certification Authorities.
3. Open the HTTPS URL in Edge or Chrome and install the app.

HTTP still lets you log in, start and stop apps, and download the certificate. Service worker install needs HTTPS.

## Using the UI

- Add an app with a folder and a start command such as `npm run start`. Use Browse to pick the folder with the system dialog, or type the path.
- Start, stop, and restart from the dashboard or app page. Stop and restart ask for confirmation.
- Optional health checks: TCP port and/or HTTP URL.
- Custom schedule: time and days. If the app is off at that time, the manager starts it. If a health check fails, it restarts the app.
- Global interval: Settings can check every N minutes. Turn it on per app or for all apps. A custom app schedule replaces the global interval for that app.
- Theme: Light, Dark, or System. System follows the phone or PC setting.

## MCP

HTTP MCP endpoint: `https://<host>:<HTTPS_PORT>/mcp`

Send `Authorization: Bearer <token>`.

Tools: `list_apps`, `get_app`, `start_app`, `stop_app`, `restart_app`, `get_app_logs`.

stdio adapter, after the manager is running:

```json
{
  "mcpServers": {
    "self-hosted-app-manager": {
      "command": "node",
      "args": ["dist/mcp-stdio.js"],
      "env": {
        "MCP_TOKEN": "paste-token-here"
      }
    }
  }
}
```

The stdio helper talks to the running manager on localhost. It does not start a second supervisor.

## Start with Windows

Run PowerShell as Administrator:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-windows.ps1
```

This builds the app and registers a startup task named `SelfHostedAppManager` that runs at boot, including when nobody is logged in.

Uninstall:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall-windows.ps1
```

If you prefer a classic Windows Service wrapper, NSSM can host `node dist/index.js` with the repository as the working directory.

## Linux later

Build the same way, then install `scripts/self-hosted-app-manager.service` as a systemd unit after copying the app to `/opt/self-hosted-app-manager`. Certificate generation on Linux uses OpenSSL.

## Tests

```powershell
npm test
npm run audit:prod
```

## Security notes

Only the UI password or MCP token can create or start apps. Commands run as the account that started the manager. Prefer a dedicated account with access only to the app folders you choose.
