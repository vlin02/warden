import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  globSync,
  lstatSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { writeIcons } from "./icons.ts";
import { brand, description, name, verifyFiles } from "./manifest.ts";
import { git, tag, tree } from "./source.ts";

const staging = "var/extension";
const read = (file: string) => readFileSync(`${staging}/${file}`, "utf8");
const save = (file: string, data: unknown) =>
  writeFileSync(`${staging}/${file}`, JSON.stringify(data, null, 2));
type Labels = Record<string, { message: string }>;

export function localize(labels: Labels, english: boolean) {
  if (labels.extName) {
    labels.extName.message = name;
  }
  if (labels.extDesc) {
    labels.extDesc.message = description;
  }
  for (const key of [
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
    "autofillSpotlightDesc",
    "autofillIframeWarningTip",
    "overrideDefaultBrowserAutofillTitle",
    "overrideDefaultBrowserAutofillDescription",
    "overrideDefaultBrowserAutoFillSettings",
    "privacyPermissionAdditionNotGrantedTitle",
    "privacyPermissionAdditionNotGrantedDescription",
    "defaultPasswordManagerCalloutDesc",
    "defaultPasswordManagerPromptTitle",
    "defaultPasswordManagerPromptTitleV2",
    "defaultPasswordManagerPromptStep2AfterAllow",
    "defaultPasswordManagerSuccessToast",
    "sharedUnlockDesktopPermissionDesc",
    "sharedUnlockDesktopPermissionWarning",
    "biometricPermissionDesc",
  ]) {
    if (labels[key]) {
      labels[key].message = labels[key].message.replaceAll("Bitwarden", name);
    }
  }
  if (english || labels.openExtension) {
    labels.openWarden = english ? { message: "Open Warden" } : labels.openExtension;
  }
  if (english) {
    labels.permitCipherDetailsDescription.message =
      "Warden sends site hostnames to your configured icons service for website icons. To find password change pages, it sends the site origin (scheme, host and port), without paths, queries or fragments.";
  } else {
    delete labels.permitCipherDetailsDescription;
  }
}

function notices() {
  const modules = `${tree}/node_modules/`;
  const sdk = `${modules}@bitwarden/sdk-internal/`;
  const originals = globSync("*.wasm", { cwd: sdk }).map((file) => readFileSync(sdk + file));
  const wasm = globSync("**/*.wasm", { cwd: staging });
  assert(wasm.length, "Missing SDK");
  for (const file of wasm) {
    const data = readFileSync(`${staging}/${file}`);
    assert(
      originals.some((original) => original.equals(data)),
      `Unexpected SDK module ${file}`,
    );
  }
  const revision = readFileSync(`${sdk}VERSION`, "utf8").trim();
  assert.match(revision, /^[a-f0-9]{40}$/);
  cpSync("LICENSE", `${staging}/LICENSE.txt`);
  const notice = readFileSync("NOTICE", "utf8");
  writeFileSync(
    `${staging}/NOTICE.txt`,
    `${notice}\nSDK source\nhttps://github.com/bitwarden/sdk-internal/tree/${revision}\n`,
  );
  cpSync(`${modules}pako/LICENSE`, `${staging}/licenses/pako.txt`);
  for (const file of ["Inter.txt", "SignalR.txt", "ng-select.txt", "protobuf-es.txt"]) {
    cpSync(`licenses/${file}`, `${staging}/licenses/${file}`);
  }
  for (const bundle of ["main", "background"]) {
    assert(read(`licenses/${bundle}.LICENSE.txt`).trim(), `Missing licenses for ${bundle}`);
  }
}

export function promote(incoming: string, current: string, previous: string) {
  if (!existsSync(current)) {
    renameSync(incoming, current);
    return;
  }
  assert(
    existsSync(`${current}/NOTICE.txt`) &&
      JSON.parse(readFileSync(`${current}/manifest.json`, "utf8")).name === name,
    "Move the unrelated dist folder before building.",
  );
  rmSync(previous, { recursive: true, force: true });
  renameSync(current, previous);
  try {
    renameSync(incoming, current);
  } catch (error) {
    renameSync(previous, current);
    throw error;
  }
}

export function release() {
  const { transform } = createRequire(import.meta.url)(
    resolve(tree, "apps/browser/webpack/manifest.js"),
  );
  const upstream = git("show", "HEAD:apps/browser/src/manifest.v3.json");
  rmSync(staging, { recursive: true, force: true });
  cpSync(`${tree}/apps/browser/build`, staging, {
    recursive: true,
    filter(file) {
      const stat = lstatSync(file);
      if (stat.isDirectory()) {
        return true;
      }
      assert(stat.isFile(), "Unexpected link in build");
      if (file.endsWith(".map")) {
        return false;
      }
      assert(
        /\.(css|js|json|html|jpg|png|svg|ttf|woff2?|wasm|LICENSE\.txt)$/.test(file),
        `Unexpected build file ${file}`,
      );
      return true;
    },
  });
  const manifest = brand(
    JSON.parse(read("manifest.json")),
    JSON.parse(transform("chrome")(upstream)),
  );
  assert.equal(`browser-v${manifest.version}`, tag);
  save("manifest.json", manifest);
  for (const locale of readdirSync(`${staging}/_locales`)) {
    const file = `_locales/${locale}/messages.json`;
    const labels: Labels = JSON.parse(read(file));
    localize(labels, locale === "en");
    save(file, labels);
  }
  writeIcons(`${staging}/images`);
  for (const mode of ["white", "dark"]) {
    rmSync(`${staging}/popup/images/logo-${mode}@2x.png`, { force: true });
  }
  verifyFiles(staging, manifest);
  for (const [file, markers] of Object.entries({
    "popup/index.html": ["<title>Warden</title>"],
    "popup/main.css": [
      "desktop-filter",
      "passkey-sheet",
      "app-vault-fab",
      "button[data-fvw-target]",
    ],
    "overlay/menu-list.css": ["vault-button", "--paper"],
  })) {
    const body = read(file);
    for (const marker of markers) {
      assert(body.includes(marker), `${file} missing ${marker}`);
    }
  }
  const normal = readFileSync(`${staging}/images/icon38.png`);
  for (const suffix of ["_locked", "_gray"]) {
    assert(!normal.equals(readFileSync(`${staging}/images/icon38${suffix}.png`)));
  }
  assert.equal(JSON.parse(read("_locales/en/messages.json")).extName.message, name);
  notices();
  promote(staging, "dist", "var/previous");
  console.log("Chrome → Load unpacked →", resolve("dist"));
}
