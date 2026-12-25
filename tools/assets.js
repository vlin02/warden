import { readFileSync } from "node:fs";
import { icon, fieldIcons } from "./icons.js";

const browser = "apps/browser/src";
const menu = browser + "/autofill/overlay/inline-menu/pages";
const svg = "libs/assets/src/svg/svgs";
const source = (name) => readFileSync("src/" + name, "utf8");
const asset = (name) =>
  'import { svg } from "../svg";\nexport const ' + name + " = svg`" + icon + "`;\n";

export const assets = {
  [browser + "/popup/scss/warden.css"]: source("popup.css"),
  [menu + "/list/suggestions.scss"]: source("suggestions.scss"),
  [menu + "/button/warden-icons.ts"]: fieldIcons,
  [menu + "/button/__snapshots__/autofill-inline-menu-button.spec.ts.snap"]: source("button.snap"),
  [svg + "/bitwarden-logo.icon.ts"]: source("wordmark.ts"),
  [svg + "/bitwarden-icon.ts"]: asset("BitwardenIcon"),
  [browser + "/autofill/content/components/icons/shield.ts"]: `import { html } from "lit";
import { IconProps } from "../common-types";
export function Shield({ariaHidden = true}: IconProps) {
  return html\`${icon.replace("<svg ", '<svg aria-hidden="${ariaHidden}" ')}\`;
}
`,
};
