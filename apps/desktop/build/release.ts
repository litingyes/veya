const versionPattern = /^\d+\.\d+\.\d+$/;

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

export function artifactNames(version: string, arch: string) {
  return {
    zip: `Veya-${version}-macos-${arch}.zip`,
    dmg: `Veya-${version}-macos-${arch}.dmg`,
  };
}
