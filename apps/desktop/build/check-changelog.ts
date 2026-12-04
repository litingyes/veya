import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { needsChangelog, parseChangelog } from "./changelog.ts";

const root = path.resolve(import.meta.dirname, "../../..");

function git(...args: string[]) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
}

async function main() {
  const messageFile = process.argv[2];

  if (!messageFile) {
    throw new Error(
      "check-changelog is a commit-msg hook; pass the commit message file.",
    );
  }

  const message = await readFile(messageFile, "utf8");

  const files = git("diff", "--cached", "--name-only", "--diff-filter=ACMR")
    .split("\n")
    .filter(Boolean);

  const changelogStaged = files.includes("docs/changelog.json");

  if (changelogStaged) {
    parseChangelog(JSON.parse(git("show", ":docs/changelog.json")));
  }

  if (!changelogStaged && needsChangelog(files, message)) {
    throw new Error(
      [
        "this commit stages user-visible source without a changelog entry.",
        'add an entry under "unreleased" in docs/changelog.json with non-empty "en" and "zh", and stage the file, or put [skip changelog] in the commit message for an internal-only change.',
      ].join("\n"),
    );
  }
}

await main().catch((error: unknown) => {
  process.stderr.write(
    `changelog: ${error instanceof Error ? error.message : String(error)}\n`,
  );

  process.exitCode = 1;
});
