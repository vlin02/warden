import { execFileSync } from "node:child_process";

const suites = {
  "apps/browser":
    "src/(autofill/|popup/|platform/popup/|vault/popup/|tools/popup/|auth/popup/|dirt/health/popup/)|runtime.background.spec|main.background.spec|browser-api.spec|browser-script-injector.service.spec",
  "libs/components": "src/(dialog/|filter-menu/|table/v2/bit-table-toolbar.component.spec)",
  "libs/common": "vault-settings.service.spec.ts",
  "libs/tools/send/send-ui": "send-table-v2.component.spec.ts",
};

for (const [project, pattern] of Object.entries(suites)) {
  execFileSync(
    "node_modules/.bin/jest",
    ["--config", project + "/jest.config.js", "--maxWorkers=2", "--testPathPatterns=" + pattern],
    { cwd: "var/clients", stdio: "inherit" },
  );
}
