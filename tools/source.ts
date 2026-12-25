import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { devNull } from "node:os";
import { resolve } from "node:path";
import { assets } from "./assets.ts";

const webpack = "apps/browser/webpack.base.js";
const repo = "https://github.com/bitwarden/clients.git";
export const tag = "browser-v2026.11.2";
const base = "61d70e5541e3db02d7a426dceede0a4a4f25c8d0";
export const tree = "var/clients";
export const git = (...args: string[]) =>
  execFileSync("git", ["-C", tree, ...args], { encoding: "utf8" });
const read = (file: string) => readFileSync(file, "utf8");
const patches = () =>
  readdirSync("patches")
    .filter((f) => f.endsWith(".patch"))
    .sort();

function feature(file: string) {
  if (file === webpack) {
    return "build";
  }
  if (file.startsWith("libs/components/")) {
    return "controls";
  }
  if (file.startsWith("libs/common/src/vault/") || file.startsWith("libs/vault/src/cipher-view/")) {
    return "vault";
  }
  if (
    file.startsWith("libs/tools/generator/components/") ||
    file.startsWith("libs/tools/send/") ||
    file.startsWith("libs/logging-angular/")
  ) {
    return "popup";
  }
  assert(file.startsWith("apps/browser/src/"), `Review unexpected edit in ${file}`);
  if (file.includes("/fido2/")) {
    return "passkeys";
  }
  if (file.includes("/autofill/")) {
    return "autofill";
  }
  if (file.includes("/vault/")) {
    return "vault";
  }
  if (
    file.includes("/background/") ||
    file.includes("/platform/browser/") ||
    file.includes("/platform/badge/") ||
    file.endsWith("-background.service.ts")
  ) {
    return "background";
  }
  return "popup";
}

const ownedFiles = (paths: string) =>
  paths.split("\0").filter((file) => file && !Object.hasOwn(assets, file));

function changes() {
  const files = ownedFiles(git("diff", "--name-only", "--no-renames", "-z", base));
  const unknown = ownedFiles(git("ls-files", "--others", "--exclude-standard", "-z"));
  assert(
    !unknown.length,
    `Review new files in var/clients and git add intended sources: ${unknown.join(", ")}`,
  );
  for (const file of files) {
    assert(
      file === webpack || /\.(ts|html|ejs|scss|css|snap)$/.test(file),
      `Unexpected file: ${file}`,
    );
  }
  git("diff", "--check", base);
  const result: Record<string, string> = {};
  for (const [name, paths] of Object.entries(Object.groupBy(files, feature))) {
    result[`${name}.patch`] = git(
      "diff",
      "--no-ext-diff",
      "--no-textconv",
      "--diff-algorithm=myers",
      "--indent-heuristic",
      "--unified=3",
      "--inter-hunk-context=0",
      `-O${devNull}`,
      "--no-renames",
      "--no-color",
      "--full-index",
      "--src-prefix=a/",
      "--dst-prefix=b/",
      base,
      "--",
      ...paths,
    );
  }
  return result;
}

function verifyBase() {
  const notice = read("NOTICE");
  assert(notice.includes(tag) && notice.includes(base), "Update NOTICE with the pinned release");
  assert.equal(git("rev-parse", "HEAD").trim(), base, "Unexpected upstream commit");
}

function setup() {
  if (!existsSync(tree)) {
    execFileSync("git", ["clone", "--depth=1", "--branch", tag, repo, tree], { stdio: "inherit" });
  }
  verifyBase();
  if (!git("status", "--porcelain")) {
    git("apply", "--index", ...patches().map((name) => resolve("patches", name)));
  }
  verifyChanges();
}

function verifyChanges() {
  const generated = changes();
  assert.deepEqual(Object.keys(generated).sort(), patches());
  for (const [name, patch] of Object.entries(generated)) {
    assert(
      patch === read(`patches/${name}`),
      "Checkout differs from patches/" +
        name +
        ". Run npm run save for intended edits, or move var/clients aside and rerun ./setup.",
    );
  }
}

export function prepare(release = false) {
  verifyBase();
  if (release) {
    verifyChanges();
  }
  syncAssets();
}

function syncAssets() {
  const staged = git("diff", "--cached", "--name-only", base, "--", ...Object.keys(assets));
  assert(!staged, `Unstage generated files and edit src/ instead:\n${staged}`);
  const stamp = "var/assets.json";
  const previous: Record<string, string> = existsSync(stamp) ? JSON.parse(read(stamp)) : {};
  const pending: [string, string][] = [];
  for (const [path, content] of Object.entries(assets)) {
    const file = `${tree}/${path}`;
    if (existsSync(file)) {
      const current = read(file);
      if (current === content) {
        continue;
      }
      assert(
        current === previous[path] ||
          (git("ls-tree", base, "--", path) && current === git("show", `${base}:${path}`)),
        `Edited generated file: ${file}. Keep asset changes in src/.`,
      );
    }
    pending.push([file, content]);
  }
  for (const [file, content] of pending) {
    writeFileSync(file, content);
  }
  const snapshot = JSON.stringify(assets);
  if (JSON.stringify(previous) !== snapshot) {
    writeFileSync(stamp, snapshot);
  }
}

function upstream() {
  const latest = git(
    "ls-remote",
    "--refs",
    "--tags",
    "--sort=-v:refname",
    repo,
    "refs/tags/browser-v*",
  )
    .split("\n")
    .map((line) => line.split("refs/tags/")[1])
    .find((name) => /^browser-v\d+\.\d+\.\d+$/.test(name));
  assert(latest, "No release tag found");
  console.log("Pinned", tag, "Latest", latest);
  if (latest === tag) {
    return;
  }
  git("fetch", "--depth=1", repo, `refs/tags/${latest}`);
  const touched = git(
    "diff",
    "--name-only",
    "--no-renames",
    base,
    "FETCH_HEAD",
    "--",
    ...Object.keys(assets),
  );
  assert(!touched, `Review changed or newly occupied asset destinations:\n${touched}`);
  const index = resolve("var/upstream.index");
  const test = (...args: string[]) =>
    execFileSync("git", args, {
      cwd: tree,
      env: { ...process.env, GIT_INDEX_FILE: index },
      stdio: "inherit",
    });
  test("read-tree", "FETCH_HEAD");
  test("apply", "--check", "--cached", ...patches().map((name) => resolve("patches", name)));
  throw new Error("New release applies cleanly. Review assets and update the pin before building.");
}

if (import.meta.main) {
  switch (process.argv[2]) {
    case "setup":
      setup();
      break;
    case "save": {
      prepare();
      const generated = changes();
      for (const file of patches()) {
        assert(generated[file], `Review removal of patches/${file}`);
      }
      for (const [file, patch] of Object.entries(generated)) {
        if (!existsSync(`patches/${file}`) || read(`patches/${file}`) !== patch) {
          writeFileSync(`patches/${file}`, patch);
        }
      }
      break;
    }
    case "check":
      prepare(true);
      break;
    case "upstream":
      verifyBase();
      upstream();
      break;
    default:
      throw new Error("Use setup, check, save or upstream");
  }
}
