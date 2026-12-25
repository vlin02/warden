import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { git, prepare, tree } from "./source.ts";
import { release } from "./release.ts";

export function checkInputs() {
  for (const key of [
    "CHANNEL",
    "FLAGS",
    "DEV_FLAGS",
    "BW_INCLUDE_CONTENT_SCRIPT_MEASUREMENTS",
    "BW_DETECT_SYNC_BOUNDARIES",
  ]) {
    assert(process.env[key] === undefined, `Unset ${key} before building Warden`);
  }
  assert(
    !existsSync(`${tree}/apps/browser/config/local.json`),
    "Remove local.json from the browser configuration before building",
  );
  const extra = git(
    "ls-files",
    "--others",
    "--",
    "apps/browser/config",
    "apps/browser/src/_locales",
    "apps/browser/src/images",
    "apps/browser/src/popup/images",
    "libs/angular/src/billing/images/premium",
  );
  assert(!extra, "Remove untracked browser config or asset files before building");
}

if (import.meta.main) {
  checkInputs();
  prepare(true);
  execFileSync("npm", ["run", "build:prod:chrome", "--workspace", "@bitwarden/browser"], {
    cwd: tree,
    stdio: "inherit",
  });
  release();
}
