import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  latestVersion,
  parseChangelog,
  renderReleaseNotes,
} from "./changelog.ts";
import { packageManifest, releaseVersion } from "./release.ts";

const root = path.resolve(import.meta.dirname, "../../..");
const release = path.join(root, "release");

async function main() {
  const [packageText, changelogText] = await Promise.all([
    readFile(path.join(root, "apps/desktop/package.json"), "utf8"),
    readFile(path.join(root, "docs/changelog.json"), "utf8"),
  ]);

  const pkg = packageManifest(packageText);
  const version = releaseVersion(pkg.version, process.env.VEYA_RELEASE_TAG);
  const changelog = parseChangelog(JSON.parse(changelogText));
  const latest = latestVersion(changelog);

  if (latest !== version) {
    throw new Error(
      `docs/changelog.json is at ${latest ?? "no release"} but apps/desktop/package.json is ${version}. Reconcile them before releasing.`,
    );
  }

  const notes = renderReleaseNotes(changelog, version);

  await mkdir(release, { recursive: true });

  const file = path.join(release, "RELEASE_NOTES.md");

  await writeFile(file, notes, "utf8");

  process.stdout.write(`release-notes: ${path.relative(root, file)}\n`);
}

await main().catch((error: unknown) => {
  process.stderr.write(
    `release-notes: ${error instanceof Error ? error.message : String(error)}\n`,
  );

  process.exitCode = 1;
});
