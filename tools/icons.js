import { readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

export const icon = readFileSync("src/icon.svg", "utf8").trim().replace(/>\s+</g, "><");
const locked = icon.replace(
  /<path fill="#fff"[^>]+\/>/,
  `<path fill="#fff" fill-rule="evenodd" d="M20 28v-5a12 12 0 0 1 24 0v5h1q4 0 4 4v16q0 4-4 4H19q-4 0-4-4V32q0-4 4-4Zm6 0h12v-5a6 6 0 0 0-12 0Zm4 13v4h4v-4a4 4 0 1 0-4 0Z"/>`,
);
const gray = icon.replace("url(#violet)", "#626775");
const alert = icon.replace(
  "</svg>",
  '<circle cx="51" cy="13" r="11" stroke="white" stroke-width="4" fill="#df2844"/></svg>',
);

export const fieldIcons = `export const logoIcon = ${JSON.stringify(icon)};
export const logoLockedIcon = ${JSON.stringify(locked)};
`;

export function writeIcons(folder) {
  for (const file of readdirSync(folder)) {
    const match = /^(icon|berry)(\d+)(_gray|_locked)?\.png$/.exec(file);
    if (file.includes("_safari")) rmSync(folder + "/" + file);
    if (!match) continue;
    const [, name, width, state] = match;
    const svg =
      name === "berry" ? alert : state === "_locked" ? locked : state === "_gray" ? gray : icon;
    const image = new Resvg(svg, { fitTo: { mode: "width", value: Number(width) } });
    writeFileSync(folder + "/" + file, image.render().asPng());
  }
}
