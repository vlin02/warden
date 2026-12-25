import { readFileSync } from "node:fs";
import { icon, fieldIcons } from "./icons.ts";

const browser = "apps/browser/src";
const menu = `${browser}/autofill/overlay/inline-menu/pages`;
const svg = "libs/assets/src/svg/svgs";
const source = (name: string) => readFileSync(`src/${name}`, "utf8");
const asset = (name: string, image: string) =>
  `import { svg } from "../svg";\nexport const ${name} = svg\`${image}\`;\n`;

export const assets: Record<string, string> = {
  [`${browser}/popup/scss/warden.css`]: source("popup.css"),
  [`${menu}/list/suggestions.scss`]: source("suggestions.scss"),
  [`${menu}/button/warden-icons.ts`]: fieldIcons,
  [`${svg}/bitwarden-logo.icon.ts`]: asset("BitwardenLogo", source("wordmark.svg").trim()),
  [`${svg}/bitwarden-icon.ts`]: asset("BitwardenIcon", icon),
  [`${browser}/autofill/content/components/icons/shield.ts`]: `import { html } from "lit";
import { IconProps } from "../common-types";
export function Shield({ariaHidden = true}: IconProps) {
  return html\`${icon.replace("<svg ", `<svg aria-hidden="\${ariaHidden}" `)}\`;
}
`,
};
