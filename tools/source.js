import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { assets } from "./assets.js";

const repo = "https://github.com/bitwarden/clients.git";
const tag = "browser-v2026.11.2";
const base = "61d70e5541e3db02d7a426dceede0a4a4f25c8d0";
const tree = "var/clients";
const git = (...args) => execFileSync("git", ["-C", tree, ...args], { encoding: "utf8" });
const read = (file) => readFileSync(file, "utf8");
const patches = () =>
  readdirSync("patches")
    .filter((f) => f.endsWith(".patch"))
    .sort();

function feature(file) {
  if (file.startsWith("libs/components/")) return "controls";
  if (file.startsWith("libs/common/src/vault/")) return "vault";
  if (file.startsWith("libs/tools/send/")) return "popup";
  assert(file.startsWith("apps/browser/src/"), "Review unexpected edit in " + file);
  if (file.includes("/fido2/")) return "passkeys";
  if (file.includes("/autofill/")) return "autofill";
  if (file.includes("/vault/")) return "vault";
  if (file.includes("/background/") || file.includes("/platform/browser/")) return "background";
  return "popup";
}

function changes() {
  const files = git("diff", "--name-only", "--no-renames", "-z", base)
    .split("\0")
    .filter((file) => file && !Object.hasOwn(assets, file));
  const unknown = git("ls-files", "--others", "--exclude-standard", "-z")
    .split("\0")
    .filter((file) => file && !Object.hasOwn(assets, file));
  assert(
    !unknown.length,
    "Review new files in var/clients and git add intended sources: " + unknown.join(", "),
  );
  for (const file of files)
    assert(
      /\.(ts|html|ejs|scss|css|snap)$|\/manifest\.v3\.json$/.test(file),
      "Unexpected file: " + file,
    );
  git("diff", "--check", base);
  const result = {};
  for (const [name, paths] of Object.entries(Object.groupBy(files, feature))) {
    result[name + ".patch"] = git(
      "diff",
      "--no-ext-diff",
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
  syncAssets();
}

function verifyChanges() {
  const generated = changes();
  assert.deepEqual(Object.keys(generated).sort(), patches());
  for (const [name, patch] of Object.entries(generated)) {
    assert(
      patch === read("patches/" + name),
      "Checkout differs from patches/" +
        name +
        ". Run npm run save for intended edits, or move var/clients aside and rerun ./setup.",
    );
  }
}

function syncAssets() {
  const stamp = "var/assets.json";
  const previous = existsSync(stamp) ? JSON.parse(read(stamp)) : {};
  for (const [path, content] of Object.entries(assets)) {
    const file = tree + "/" + path;
    if (!existsSync(file)) continue;
    if (read(file) === content) continue;
    const original = previous[path] ?? git("show", base + ":" + path);
    assert(
      original === read(file),
      "Edited generated file: " + file + ". Keep asset changes in src/.",
    );
  }
  for (const [path, content] of Object.entries(assets)) writeFileSync(tree + "/" + path, content);
  writeFileSync(stamp, JSON.stringify(assets));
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
  if (latest === tag) return;
  git("fetch", "--depth=1", repo, "refs/tags/" + latest);
  const index = resolve("var/upstream.index");
  const test = (...args) =>
    execFileSync("git", args, {
      cwd: tree,
      env: { ...process.env, GIT_INDEX_FILE: index },
      stdio: "inherit",
    });
  test("read-tree", "FETCH_HEAD");
  test("apply", "--check", "--cached", ...patches().map((name) => resolve("patches", name)));
  throw new Error("New release applies cleanly. Review assets and update the pin before building.");
}

const command = process.argv[2];
if (command === "setup") setup();
else {
  verifyBase();
  switch (command) {
    case "save": {
      const generated = changes();
      for (const file of patches()) assert(generated[file], "Review removal of patches/" + file);
      for (const [file, patch] of Object.entries(generated))
        writeFileSync("patches/" + file, patch);
      break;
    }
    case "assets":
      syncAssets();
      break;
    case "check":
      verifyChanges();
      syncAssets();
      break;
    case "upstream":
      upstream();
      break;
    default:
      throw new Error("Use setup, check, save, assets or upstream");
  }
}
