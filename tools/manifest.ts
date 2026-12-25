import assert from "node:assert/strict";
import { globSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import pkg from "../package.json" with { type: "json" };

export const name = "Warden";
export const description = pkg.description;

type Icons = Record<string, string>;
type Script = { js?: string[]; css?: string[]; matches: string[]; exclude_matches: string[] };
type Manifest = {
  name: string;
  short_name: string;
  version: string;
  description: string;
  author?: string;
  homepage_url?: string;
  icons: Icons;
  action: { default_title: string; default_icon: Icons; default_popup: string };
  background: { service_worker: string };
  content_scripts: Script[];
  sandbox: { pages: string[] };
  side_panel: { default_path: string };
  storage: { managed_schema: string };
  web_accessible_resources: { resources: string[] }[];
};

export function brand(manifest: Manifest, expected: unknown) {
  assert.deepEqual(manifest, expected, "Chrome manifest drifted from upstream");
  const triggers = manifest.content_scripts.filter((entry) =>
    entry.js?.includes("content/trigger-autofill-script-injection.js"),
  );
  assert.equal(triggers.length, 1, "Expected one autofill trigger");
  const [trigger] = triggers;
  assert.deepEqual(trigger.matches, ["*://*/*", "file:///*"]);
  assert.deepEqual(trigger.exclude_matches, ["*://*/*.xml*", "file:///*.xml*"]);
  trigger.matches = ["*://*/*"];
  trigger.exclude_matches = ["*://*/*.xml*"];
  delete manifest.author;
  delete manifest.homepage_url;
  manifest.name = name;
  manifest.short_name = name;
  manifest.action.default_title = name;
  manifest.description = description;
  return manifest;
}

export function verifyFiles(root: string, manifest: Manifest) {
  const files = [
    manifest.background.service_worker,
    manifest.action.default_popup,
    manifest.side_panel.default_path,
    manifest.storage.managed_schema,
    ...manifest.sandbox.pages,
    ...Object.values(manifest.icons),
    ...Object.values(manifest.action.default_icon),
    ...manifest.content_scripts.flatMap((entry) => [...(entry.js ?? []), ...(entry.css ?? [])]),
    ...manifest.web_accessible_resources.flatMap((entry) => entry.resources),
    "assets/popup/app.js",
    "offscreen-document/index.html",
  ];
  for (const html of globSync("**/*.html", { cwd: root })) {
    const page = readFileSync(join(root, html), "utf8");
    for (const [, url] of page.matchAll(
      /<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi,
    )) {
      files.push(join(dirname(html), url));
    }
  }
  for (const file of files) {
    const matches = file.includes("*") ? globSync(file, { cwd: root }) : [file];
    assert(
      matches.some((path) => {
        const stat = statSync(join(root, path), { throwIfNoEntry: false });
        return stat?.isFile() && stat.size > 0;
      }),
      `Missing extension file ${file}`,
    );
  }
  for (const [size, path] of Object.entries({
    ...manifest.icons,
    ...manifest.action.default_icon,
  })) {
    const png = readFileSync(join(root, path));
    assert.equal(png.readUInt32BE(16), Number(size));
    assert.equal(png.readUInt32BE(20), Number(size));
  }
}
