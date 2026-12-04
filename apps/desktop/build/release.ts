const versionPattern = /^\d+\.\d+\.\d+$/;

export const docsUrl = "https://litingyes.github.io/veya";

export function releaseVersion(version: string, tag?: string) {
  if (!versionPattern.test(version)) {
    throw new Error(
      `The app version must be major.minor.patch, got "${version}". CFBundleShortVersionString cannot carry a prerelease suffix.`,
    );
  }

  if (tag && tag !== `v${version}`) {
    throw new Error(
      `Release tag "${tag}" does not match apps/desktop/package.json "${version}". Tag the commit v${version}.`,
    );
  }

  return version;
}

export function packageManifest(text: string) {
  const value: unknown = JSON.parse(text);

  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    typeof value.version !== "string"
  ) {
    throw new Error("apps/desktop/package.json has no version");
  }

  return { ...value, version: value.version };
}

export function artifactNames(version: string, arch: string) {
  return {
    zip: `Veya-${version}-macos-${arch}.zip`,
    dmg: `Veya-${version}-macos-${arch}.dmg`,
  };
}

export function nextReleaseVersion(current: string, next: string) {
  if (!versionPattern.test(current)) {
    throw new Error(
      `The current version must be major.minor.patch, got "${current}".`,
    );
  }

  releaseVersion(next);

  const [currentMajor, currentMinor, currentPatch] = current
    .split(".")
    .map(Number);

  const [nextMajor, nextMinor, nextPatch] = next.split(".").map(Number);

  const comparison =
    (nextMajor ?? 0) - (currentMajor ?? 0) ||
    (nextMinor ?? 0) - (currentMinor ?? 0) ||
    (nextPatch ?? 0) - (currentPatch ?? 0);

  if (comparison <= 0) {
    throw new Error(
      `The next version ${next} must be greater than ${current}.`,
    );
  }

  return next;
}
