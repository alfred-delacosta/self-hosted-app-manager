import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { parseEnvFile, resolveRuntimeConfig } from "../src/config/env.ts";

describe("env loading", () => {
  it("parses comments, quotes, and blanks", () => {
    const parsed = parseEnvFile(`
# comment
HOST=0.0.0.0
PORT="8787"
HTTP_PORT='8788'
`);
    assert.equal(parsed.HOST, "0.0.0.0");
    assert.equal(parsed.PORT, "8787");
    assert.equal(parsed.HTTP_PORT, "8788");
  });

  it("uses defaults and PORT alias", () => {
    const config = resolveRuntimeConfig({}, "C:/repo", "C:/repo");
    assert.equal(config.host, "0.0.0.0");
    assert.equal(config.httpsPort, 8787);
    assert.equal(config.httpPort, 8788);
    assert.equal(config.dataDir, path.join("C:/repo", "data"));
  });

  it("honors HOST, HTTPS_PORT, HTTP_PORT, and DATA_DIR", () => {
    const config = resolveRuntimeConfig(
      { HOST: "127.0.0.1", PORT: "9000", HTTPS_PORT: "9001", HTTP_PORT: "9002", DATA_DIR: "runtime" },
      "C:/repo",
      "C:/repo",
    );
    assert.equal(config.host, "127.0.0.1");
    assert.equal(config.httpsPort, 9001);
    assert.equal(config.httpPort, 9002);
    assert.equal(config.dataDir, path.resolve("C:/repo", "runtime"));
  });
});
