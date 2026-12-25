import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { brand, verifyFiles } from "../tools/manifest.ts";
import { localize, promote } from "../tools/release.ts";
import { checkInputs } from "../tools/build.ts";

function folder(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "warden-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function upstream() {
  const script = {
    matches: ["*://*/*", "file:///*"],
    exclude_matches: ["*://*/*.xml*", "file:///*.xml*"],
  };
  return {
    name: "__MSG_extName__",
    short_name: "Bitwarden",
    description: "__MSG_extDesc__",
    version: "2027.1.0",
    author: "Bitwarden Inc.",
    homepage_url: "https://bitwarden.com",
    icons: {},
    action: { default_title: "Bitwarden", default_icon: {}, default_popup: "popup/index.html" },
    background: { service_worker: "background.js" },
    content_scripts: [
      { ...script, js: ["content/listener.js"] },
      { ...script, js: ["content/trigger-autofill-script-injection.js"] },
    ],
    sandbox: { pages: [] },
    side_panel: { default_path: "side.html" },
    storage: { managed_schema: "schema.json" },
    web_accessible_resources: [{ resources: ["popup/fonts/*"] }],
  };
}

test("branding keeps upstream versions and restricts only the autofill trigger", () => {
  const source = upstream();
  const manifest = brand(structuredClone(source), source);
  assert.equal(manifest.name, "Warden");
  assert.equal(manifest.version, source.version);
  assert(!("author" in manifest || "homepage_url" in manifest));
  assert.deepEqual(manifest.content_scripts[0], source.content_scripts[0]);
  assert.deepEqual(manifest.content_scripts[1].matches, ["*://*/*"]);
  assert.deepEqual(manifest.content_scripts[1].exclude_matches, ["*://*/*.xml*"]);
});

test("unexpected permissions, trigger changes or unreviewed matches stop packaging", () => {
  const altered = { ...upstream(), permissions: ["tabs"] };
  assert.throws(() => brand(altered, upstream()), /drifted/);
  for (const count of [0, 2]) {
    const manifest = upstream();
    const trigger = manifest.content_scripts.pop();
    assert(trigger);
    manifest.content_scripts.push(...Array(count).fill(trigger));
    assert.throws(() => brand(manifest, structuredClone(manifest)), /one autofill trigger/);
  }
  const manifest = upstream();
  manifest.content_scripts[1].matches.push("https://example.com/*");
  assert.throws(() => brand(manifest, structuredClone(manifest)));
});

test("check dynamic chunks, extension pages, relative dependencies and nonempty resource globs", (t) => {
  const dir = folder(t);
  const files = [
    "assets/popup/app.js",
    "offscreen-document/index.html",
    "background.js",
    "side.html",
    "schema.json",
    "content/listener.js",
    "content/trigger-autofill-script-injection.js",
    "popup/fonts/inter.woff2",
    "popup/main.js",
    "popup/main.css",
  ];
  for (const sub of ["assets/popup", "offscreen-document", "popup/fonts", "content"]) {
    mkdirSync(join(dir, sub), { recursive: true });
  }
  writeFileSync(
    join(dir, "popup/index.html"),
    '<base href=""><script src="../popup/main.js"></script><link rel="stylesheet" href="main.css">',
  );
  for (const file of files) {
    writeFileSync(join(dir, file), "ok");
  }
  verifyFiles(dir, upstream());
  for (const file of files) {
    rmSync(join(dir, file));
    assert.throws(() => verifyFiles(dir, upstream()), /Missing extension file/);
    writeFileSync(join(dir, file), "ok");
  }
});

test("permission prompts name the extension and preserve the desktop app name", () => {
  const labels = {
    biometricPermissionDesc: { message: "Bitwarden requests permission" },
    nativeMessagingPermissionErrorDesc: { message: "Bitwarden Desktop Application" },
    permitCipherDetailsDescription: { message: "Old disclosure" },
  };
  localize(labels, true);
  assert.equal(labels.biometricPermissionDesc.message, "Warden requests permission");
  assert.equal(labels.nativeMessagingPermissionErrorDesc.message, "Bitwarden Desktop Application");
  assert.match(labels.permitCipherDetailsDescription.message, /site origin/);
});

test("rejected build flags never print their values", () => {
  const previous = process.env.CHANNEL;
  try {
    process.env.CHANNEL = "example-override";
    assert.throws(checkInputs, { message: "Unset CHANNEL before building Warden" });
  } finally {
    if (previous === undefined) {
      delete process.env.CHANNEL;
    } else {
      process.env.CHANNEL = previous;
    }
  }
});

test("a failed promotion restores the previous extension", (t) => {
  const dir = folder(t);
  const current = join(dir, "dist");
  const previous = join(dir, "previous");
  mkdirSync(current);
  writeFileSync(join(current, "NOTICE.txt"), "old");
  writeFileSync(join(current, "manifest.json"), JSON.stringify({ name: "Warden" }));
  assert.throws(() => promote(join(dir, "missing"), current, previous), { code: "ENOENT" });
  assert.equal(readFileSync(join(current, "NOTICE.txt"), "utf8"), "old");
  assert(!existsSync(previous));
});
