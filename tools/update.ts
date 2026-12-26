import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { assets } from "./assets.ts";
import { base, git, repo, setup, tag, tree } from "./source.ts";

type Release = {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; state: string }[];
};

export function latestBrowser(releases: Release[]) {
  const stable = releases.filter(
    (r) => !r.draft && !r.prerelease && /^browser-v\d+\.\d+\.\d+$/.test(r.tag_name),
  );
  const latest = stable.sort((a, b) => compare(b.tag_name, a.tag_name))[0];
  assert(latest, "No stable browser release found");
  const version = latest.tag_name.slice("browser-v".length);
  assert(
    latest.assets.some(
      (a) => a.state === "uploaded" && a.name.endsWith(`dist-chrome-${version}.zip`),
    ),
    `No Chrome download for ${latest.tag_name}`,
  );
  return latest.tag_name;
}

function compare(a: string, b: string) {
  return a.localeCompare(b, "en", { numeric: true });
}

function output(name: string, value: string) {
  console.log(name, value);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  }
}

function detect() {
  assert.equal(gitTag(tag), base, "Pinned Bitwarden tag has moved");
  if (process.env.GITHUB_ACTIONS && process.env.GITHUB_REPOSITORY) {
    const previous = execFileSync(
      "gh",
      ["api", `repos/${process.env.GITHUB_REPOSITORY}/releases/latest`, "--jq", ".tag_name"],
      { encoding: "utf8" },
    ).trim();
    assert.match(previous, /^v\d+\.\d+\.\d+$/);
    const version = previous.replace(/\d+$/, (n) => String(Number(n) + 1));
    output("version", version);
    if (process.env.MANUAL_VERSION) {
      assert.equal(process.env.MANUAL_VERSION, version, "Expected the next Warden version");
      output("browser", tag);
      return;
    }
    const pending = execFileSync("git", ["ls-remote", "origin", `refs/tags/${version}`], {
      encoding: "utf8",
    }).split("\t")[0];
    if (pending) {
      assert.equal(pending, process.env.GITHUB_SHA, `Unexpected tag ${version}`);
      const subject = execFileSync("git", ["log", "-1", "--format=%ae %s"], { encoding: "utf8" });
      assert.equal(
        subject.trim(),
        `41898282+github-actions[bot]@users.noreply.github.com Update Bitwarden to ${tag}`,
      );
      output("browser", tag);
      output("resume", "true");
      return;
    }
  }
  const releases = execFileSync(
    "gh",
    [
      "api",
      "repos/bitwarden/clients/releases?per_page=100",
      "--jq",
      "map({tag_name,draft,prerelease,assets:[.assets[]|{name,state}]})",
    ],
    { encoding: "utf8" },
  );
  const latest = latestBrowser(JSON.parse(releases));
  output("browser", latest);
  assert(compare(latest, tag) >= 0, "Published browser release is behind the Warden pin");
  output("changed", String(latest !== tag));
}

function gitTag(name: string) {
  const ref = `refs/tags/${name}`;
  const refs = execFileSync("git", ["ls-remote", "--exit-code", repo, ref, `${ref}^{}`], {
    encoding: "utf8",
  });
  return refs.trim().split("\n").at(-1)?.split("\t")[0];
}

function reconcile(next: string) {
  assert(/^browser-v\d+\.\d+\.\d+$/.test(next) && compare(next, tag) > 0);
  assert(!existsSync(tree), "Run the upgrade in a fresh Warden checkout");
  setup();
  git("fetch", "--depth=1", repo, `refs/tags/${next}`);
  const sha = git("rev-parse", "FETCH_HEAD^{commit}").trim();
  assert.equal(sha, gitTag(next));
  const changed = git(
    "diff",
    "--name-only",
    "--no-renames",
    base,
    sha,
    "--",
    ...Object.keys(assets),
  );
  assert(!changed, `Review Warden asset destinations:\n${changed}`);
  const merged = git(
    "merge-tree",
    "--write-tree",
    "--name-only",
    "--no-messages",
    `--merge-base=${base}`,
    sha,
    git("write-tree").trim(),
  ).trim();
  git("switch", "--detach", "--discard-changes", sha);
  git("read-tree", "--reset", "-u", merged);
  for (const file of ["tools/source.ts", "NOTICE"]) {
    const text = readFileSync(file, "utf8");
    assert(text.includes(tag) && text.includes(base));
    writeFileSync(
      file,
      text
        .replace(tag, next)
        .replace(base, sha)
        .replace(
          /Modified \d{4}-\d{2}-\d{2} from/,
          `Modified ${new Date().toISOString().slice(0, 10)} from`,
        ),
    );
  }
  execFileSync(process.execPath, ["tools/source.ts", "save"], { stdio: "inherit" });
  output("commit", sha);
}

if (import.meta.main) {
  if (process.argv[2]) {
    reconcile(process.argv[2]);
  } else {
    detect();
  }
}
