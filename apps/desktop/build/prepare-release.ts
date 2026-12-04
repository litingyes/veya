import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { latestVersion, parseChangelog, withRelease } from "./changelog.ts";
import {
  nextReleaseVersion,
  packageManifest,
  releaseVersion,
} from "./release.ts";

const root = path.resolve(import.meta.dirname, "../../..");

function today() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${date.getFullYear()}-${month}-${day}`;
}

async function main() {
  const next = process.argv[2];

  if (!next) {
    throw new Error("Pass the next version, for example 0.2.0.");
  }

  const packageFile = path.join(root, "apps/desktop/package.json");
  const changelogFile = path.join(root, "docs/changelog.json");

  const [packageText, changelogText] = await Promise.all([
    readFile(packageFile, "utf8"),
    readFile(changelogFile, "utf8"),
  ]);

  const pkg = packageManifest(packageText);
  const current = releaseVersion(pkg.version);
  const changelog = parseChangelog(JSON.parse(changelogText));
  const latest = latestVersion(changelog);

  if (latest !== current) {
    throw new Error(
      `docs/changelog.json is at ${latest ?? "no release"} but apps/desktop/package.json is ${current}. Reconcile them before preparing a release.`,
    );
  }

  const version = nextReleaseVersion(current, next);
  const date = today();
  const updatedChangelog = withRelease(changelog, version, date);
  const updatedPackage = `${JSON.stringify({ ...pkg, version }, null, 2)}\n`;
  const updatedChangelogText = `${JSON.stringify(updatedChangelog, null, 2)}\n`;

  await writeFile(packageFile, updatedPackage, "utf8");

  await writeFile(changelogFile, updatedChangelogText, "utf8");

  const lines = [
    `prepare-release: apps/desktop/package.json ${current} -> ${version}`,
    `prepare-release: docs/changelog.json unreleased -> ${version} (${date})`,
    "prepare-release: next: pnpm check",
    "prepare-release: next: git add docs/changelog.json apps/desktop/package.json",
    `prepare-release: next: git commit -m "chore(release): ${version}"`,
    `prepare-release: next: git tag -a v${version} -m "Veya ${version}"`,
    `prepare-release: next: git push origin release v${version}`,
  ];

  process.stdout.write(`${lines.join("\n")}\n`);
}

await main().catch((error: unknown) => {
  process.stderr.write(
    `prepare-release: ${error instanceof Error ? error.message : String(error)}\n`,
  );

  process.exitCode = 1;
});
