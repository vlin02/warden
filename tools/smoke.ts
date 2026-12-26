import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const { chromium } = createRequire(resolve("var/clients/package.json"))("playwright");
const extension = resolve("var/unpacked");
const browser = await chromium.launchPersistentContext("", {
  headless: false,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});

try {
  const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent("serviceworker"));
  const page = await browser.newPage();
  const errors: Error[] = [];
  page.on("pageerror", (error: Error) => errors.push(error));
  await page.goto(
    `chrome-extension://${new URL(worker.url()).host}/popup/index.html?uilocation=tab`,
  );
  await page.locator("#default-password-manager-prompt-title, input[type=email]").first().waitFor();
  assert.equal(await page.title(), "Warden");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
