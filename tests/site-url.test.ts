import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectSiteUrl, resolveSiteUrl } from "../src/site/url.ts";

const ESC = "\u001b";

describe("site URL detection", () => {
  it("reads Vite output with color codes inside the URL", () => {
    const logs = [
      "[2026-12-28T04:16:36.649Z] start npm run dev",
      `  ${ESC}[32m➜${ESC}[39m  ${ESC}[1mLocal${ESC}[22m:   ${ESC}[36mhttp://localhost:${ESC}[1m5173${ESC}[22m/${ESC}[39m`,
      `  ${ESC}[32m➜${ESC}[39m  ${ESC}[1mNetwork${ESC}[22m: ${ESC}[36mhttp://192.168.1.20:${ESC}[1m5173${ESC}[22m/${ESC}[39m`,
    ].join("\n");
    assert.equal(detectSiteUrl(logs), "http://localhost:5173/");
  });

  it("uses a LAN address when no local address is printed", () => {
    assert.equal(detectSiteUrl("Server ready at http://10.0.0.5:8080."), "http://10.0.0.5:8080/");
  });

  it("finds a wildcard listen address", () => {
    assert.equal(detectSiteUrl("Listening on http://0.0.0.0:3000"), "http://0.0.0.0:3000/");
  });

  it("ignores file paths and documentation links", () => {
    const logs = [
      "at httpServerStart (file:///C:/Users/AJ/repos/app/node_modules/vite/dist/node/chunks/node.js:14669:10)",
      "See https://vite.dev/guide/ for help",
      "npm notice https://registry.npmjs.org/",
    ].join("\n");
    assert.equal(detectSiteUrl(logs), undefined);
  });

  it("prefers the most recent start over older runs", () => {
    const logs = [
      "[2026-12-27T10:00:00.000Z] start npm start",
      "Listening on http://localhost:3000",
      "[2026-12-27T10:05:00.000Z] exit 0",
      "[2026-12-28T10:00:00.000Z] start npm start",
      "Listening on http://localhost:4000",
    ].join("\n");
    assert.equal(detectSiteUrl(logs), "http://localhost:4000/");
  });

  it("falls back to an older run when the latest run printed no URL", () => {
    const logs = [
      "[2026-12-27T10:00:00.000Z] start npm start",
      "Listening on http://localhost:3000",
      "[2026-12-28T10:00:00.000Z] start npm start",
      "Error: Port 3000 is already in use",
    ].join("\n");
    assert.equal(detectSiteUrl(logs), "http://localhost:3000/");
  });
});

describe("site URL host rewrite", () => {
  it("swaps local hosts for the address the manager is browsed on", () => {
    assert.equal(resolveSiteUrl("http://localhost:5173/", "10.0.0.112:6006"), "http://10.0.0.112:5173/");
    assert.equal(resolveSiteUrl("http://0.0.0.0:3000/", "10.0.0.112:6006"), "http://10.0.0.112:3000/");
  });

  it("keeps local hosts when the manager is browsed locally", () => {
    assert.equal(resolveSiteUrl("http://127.0.0.1:5173/", "localhost:6007"), "http://127.0.0.1:5173/");
    assert.equal(resolveSiteUrl("http://0.0.0.0:3000/", "localhost:6007"), "http://localhost:3000/");
  });

  it("leaves LAN and named hosts alone", () => {
    assert.equal(resolveSiteUrl("http://192.168.1.20:5173/", "10.0.0.112:6006"), "http://192.168.1.20:5173/");
  });
});
