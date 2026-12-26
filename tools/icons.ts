import { readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

export const icon = readFileSync("src/icon.svg", "utf8").trim().replace(/>\s+</g, "><");
const locked = icon.replace(
  /<path fill="#6637df"[^>]+\/>/,
  `<path fill="#6637df" d="M14 9h36v25c0 8-10 16-18 20.8C24 50 14 42 14 34Z"/><path fill="#fff" transform="translate(4.8 5.5) scale(.85)" fill-rule="evenodd" d="M21 25v-4a11 11 0 0 1 22 0v4q3 0 3 3v14q0 3-3 3H21q-3 0-3-3V28q0-3 3-3Zm6 0h10v-4a5 5 0 0 0-10 0Zm3 11v4h4v-4a4 4 0 1 0-4 0Z"/>`,
);
const gray = icon.replace("#c8b7f3", "#c7cad1").replace("#6637df", "#626775");
const alert = icon.replace(
  "</svg>",
  '<circle cx="51" cy="13" r="11" stroke="white" stroke-width="4" fill="#df2844"/></svg>',
);

export const fieldIcons = `export const logoIcon = ${JSON.stringify(icon)};
export const logoLockedIcon = ${JSON.stringify(locked)};
`;

export function writeIcons(folder: string) {
  for (const file of readdirSync(folder)) {
    const match = /^(icon|berry)(\d+)(_gray|_locked)?\.png$/.exec(file);
    if (file.includes("_safari")) {
      rmSync(`${folder}/${file}`);
    }
    if (!match) {
      continue;
    }
    const [, name, width, state] = match;
    const svg =
      name === "berry" ? alert : state === "_locked" ? locked : state === "_gray" ? gray : icon;
    const image = new Resvg(svg, { fitTo: { mode: "width", value: Number(width) } });
    writeFileSync(`${folder}/${file}`, image.render().asPng());
  }
}
