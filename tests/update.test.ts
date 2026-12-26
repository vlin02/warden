import assert from "node:assert/strict";
import { test } from "node:test";
import { latestBrowser } from "../tools/update.ts";

function release(version: string) {
  return {
    tag_name: `browser-v${version}`,
    draft: false,
    prerelease: false,
    assets: [{ name: `oss-dist-chrome-${version}.zip`, state: "uploaded" }],
  };
}

test("select the newest published stable browser, regardless of listing order", () => {
  assert.equal(
    latestBrowser([
      { ...release("2027.2.0"), tag_name: "desktop-v2027.2.0" },
      { ...release("2027.1.1"), draft: true },
      { ...release("2027.1.0"), prerelease: true },
      release("2026.12.1-beta.1"),
      release("2026.9.2"),
      release("2026.10.11"),
      release("2026.10.2"),
    ]),
    "browser-v2026.10.11",
  );
});

test("an incomplete release stops the update rather than silently selecting an old build", () => {
  assert.throws(() => latestBrowser([]), /No stable/);
  for (const name of ["dist-firefox-2026.11.2.zip", "dist-chrome-2026.11.1.zip"]) {
    assert.throws(
      () =>
        latestBrowser([
          release("2026.11.1"),
          { ...release("2026.11.2"), assets: [{ name, state: "uploaded" }] },
        ]),
      /No Chrome/,
    );
  }
});
