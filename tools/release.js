import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeIcons } from "./icons.js";

const tree = "var/clients";
const staging = "var/extension";
const read = (file) => readFileSync(staging + "/" + file, "utf8");
const json = (file) => JSON.parse(read(file));
const save = (file, data) => writeFileSync(staging + "/" + file, JSON.stringify(data, null, 2));
const name = "Warden";
const { description } = JSON.parse(readFileSync("package.json"));

function verifyManifest(manifest) {
  const original = execFileSync("git", [
    "-C",
    tree,
    "show",
    "HEAD:apps/browser/src/manifest.v3.json",
  ]);
  const { transform } = createRequire(import.meta.url)(
    resolve(tree, "apps/browser/webpack/manifest.js"),
  );
  const expected = JSON.parse(transform("chrome")(original));
  const trigger = expected.content_scripts.find((entry) =>
    entry.js?.includes("content/trigger-autofill-script-injection.js"),
  );
  trigger.matches = ["*://*/*"];
  trigger.exclude_matches = ["*://*/*.xml*"];
  delete expected.author;
  delete expected.homepage_url;
  expected.name = expected.short_name = expected.action.default_title = name;
  expected.description = description;
  assert.deepEqual(manifest, expected);
  for (const file of [
    manifest.background.service_worker,
    manifest.action.default_popup,
    ...Object.values(manifest.icons),
    ...manifest.content_scripts.flatMap((entry) => [...(entry.js ?? []), ...(entry.css ?? [])]),
  ]) {
    assert(existsSync(staging + "/" + file), "Missing extension file " + file);
  }
}

function localize() {
  const keys = [
    "appName",
    "appLogoLabel",
    "aboutBitwarden",
    "bitwardenVault",
    "bitwardenOverlayButton",
    "bitwardenOverlayMenuAvailable",
    "toggleBitwardenVaultOverlay",
    "saveToBitwarden",
    "welcomeToBitwarden",
    "notificationAddDesc",
    "notificationChangeDesc",
    "notificationLoginSaveConfirmation",
    "notificationLoginUpdatedConfirmation",
    "notificationUnlockDesc",
  ];
  for (const locale of readdirSync(staging + "/_locales")) {
    const file = "_locales/" + locale + "/messages.json";
    const labels = json(file);
    if (labels.extName) labels.extName.message = name;
    if (labels.extDesc) labels.extDesc.message = description;
    for (const key of keys) {
      if (labels[key]) labels[key].message = labels[key].message.replaceAll("Bitwarden", name);
    }
    save(file, labels);
  }
}

rmSync(staging, { recursive: true, force: true });
cpSync(tree + "/apps/browser/build", staging, {
  recursive: true,
  filter: (file) => !file.endsWith(".map"),
});
const manifest = json("manifest.json");
manifest.name = name;
verifyManifest(manifest);
save("manifest.json", manifest);
localize();
writeIcons(staging + "/images");
for (const mode of ["white", "dark"])
  rmSync(staging + "/popup/images/logo-" + mode + "@2x.png", { force: true });
for (const [file, markers] of Object.entries({
  "popup/index.html": ["<title>Warden</title>"],
  "popup/main.css": ["desktop-filter", "passkey-sheet", "app-vault-fab", "button[data-fvw-target]"],
  "assets/popup/app.js": ["isOther", "displayRows", "warden-menu-popout"],
  "overlay/menu-list.css": ["vault-button", "--paper"],
  "overlay/menu-list.js": ["openInlineVault", "icon38.png"],
  "background.js": ["openInlineVault"],
})) {
  const body = read(file);
  for (const marker of markers) assert(body.includes(marker), file + " missing " + marker);
}
for (const [size, path] of Object.entries(manifest.icons)) {
  const png = readFileSync(staging + "/" + path);
  assert.equal(png.readUInt32BE(16), Number(size));
  assert.equal(png.readUInt32BE(20), Number(size));
}
for (const suffix of ["_locked", "_gray"]) {
  assert(
    !readFileSync(staging + "/images/icon38.png").equals(
      readFileSync(staging + "/images/icon38" + suffix + ".png"),
    ),
  );
}
assert.equal(json("_locales/en/messages.json").extName.message, name);
for (const file of ["LICENSE", "NOTICE"]) cpSync(file, staging + "/" + file + ".txt");
if (existsSync("dist")) {
  assert(
    existsSync("dist/NOTICE.txt") && JSON.parse(readFileSync("dist/manifest.json")).name === name,
    "Move the unrelated dist folder before building.",
  );
  rmSync("var/previous", { recursive: true, force: true });
  renameSync("dist", "var/previous");
}
renameSync(staging, "dist");
console.log("Chrome → Load unpacked →", resolve("dist"));
