import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { prepare, tree } from "./source.ts";

const suites = {
  "apps/browser":
    "src/(platform/badge/|autofill/|popup/|platform/popup/|vault/popup/|tools/popup/|auth/popup/|dirt/health/popup/)|runtime.background.spec|main.background.spec|browser-api.spec|browser-script-injector.service.spec",
  "libs/vault": "src/cipher-view/",
  "libs/components":
    "src/(toast/|async-actions/|dialog/|filter-menu/|table/v2/bit-table-toolbar.component.spec)",
  "libs/common":
    "(fido2-authenticator|fido2-client|vault-settings|default-change-login-password|cipher).service.spec.ts",
  "libs/tools/send/send-ui": "send-table-v2.component.spec.ts",
};

const files = process.argv.slice(2);
const projectFor = (file: string) =>
  Object.keys(suites).find((project) => file.startsWith(`${project}/`));
for (const file of files) {
  assert(
    projectFor(file) && file.endsWith(".spec.ts"),
    `Expected a project-relative spec path: ${file}`,
  );
}
prepare();
for (const [project, pattern] of Object.entries(suites)) {
  const selected = files.filter((file) => projectFor(file) === project);
  if (files.length && !selected.length) {
    continue;
  }
  const filter = files.length
    ? ["--runTestsByPath", ...selected]
    : [`--testPathPatterns=${pattern}`];
  execFileSync(
    "node_modules/.bin/jest",
    ["--config", `${project}/jest.config.js`, "--maxWorkers=2", ...filter],
    { cwd: tree, stdio: "inherit" },
  );
}
