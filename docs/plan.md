# Grand plan: Self-Hosted App Manager

This is the living grand plan for the repository. Do not store secrets here.

## Goal

A Windows-first, Linux-ready manager for self-hosted apps that live in different folders and start with different commands. The LAN UI is a mobile-first PWA. MCP lets an agent start and stop apps. The manager starts with the operating system.

## Decisions

- Node.js and TypeScript, vanilla HTML and a little vanilla JS
- Password login for the UI, API token for MCP
- Hybrid health: process tree plus optional port or HTTP check
- Stop: graceful process-tree stop, then force-kill
- Windows startup via a boot task or service wrapper, then auto-start flagged apps
- MCP over HTTPS and stdio
- HOST and ports from `.env`
- Light, dark, and system themes
- Revised Section 508 / WCAG contrast for colors, buttons, and text
- Built-in HTTPS with a local certificate, HTTP fallback, and trust docs
- Per-app clock schedules plus a global repeating check interval
- Unit tests with Node `node:test`

## Scheduling

- Each app can have its own clock schedule (time and days)
- Global setting: repeating interval, for example every 15 minutes
- The interval can be enabled per app or for all apps
- If an app has its own schedule enabled, that schedule replaces the global interval for that app

## Status

The first implementation is on the current feature branch. Keep this file updated as later goals are added.
