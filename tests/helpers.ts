import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensureDataDirs, getDataPaths } from "../src/config/paths.ts";
import { AppStore } from "../src/store/store.ts";

export function tempDir(prefix = "sham-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function tempStore() {
  const root = tempDir();
  const paths = getDataPaths(root);
  ensureDataDirs(paths);
  return { root, paths, store: new AppStore(paths) };
}
