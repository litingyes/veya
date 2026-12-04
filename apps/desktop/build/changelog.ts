import { docsUrl } from "./release.ts";

const versionPattern = /^\d+\.\d+\.\d+$/;

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const kinds = [
  "added",
  "changed",
  "deprecated",
  "removed",
  "fixed",
  "security",
] as const;

const labels = {
  added: "Added",
  changed: "Changed",
  deprecated: "Deprecated",
  removed: "Removed",
  fixed: "Fixed",
  security: "Security",
};

type Kind = (typeof kinds)[number];

type Entry = { kind: Kind; en: string; zh: string };

type Release = { version: string; date: string; entries: Entry[] };

type Changelog = { unreleased: Entry[]; releases: Release[] };

function isKind(value: unknown): value is Kind {
  return typeof value === "string" && kinds.some((kind) => kind === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, field: string) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`The changelog ${field} must be a non-empty string.`);
  }

  return value;
}

function isDate(value: string) {
  if (!datePattern.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function parseEntry(value: unknown, position: string) {
  if (!isRecord(value)) {
    throw new Error(`The changelog entry ${position} must be an object.`);
  }

  if (!isKind(value.kind)) {
    throw new Error(
      `The changelog entry ${position} has an unknown kind "${String(value.kind)}".`,
    );
  }

  return {
    kind: value.kind,
    en: text(value.en, `entry ${position} "en"`),
    zh: text(value.zh, `entry ${position} "zh"`),
  };
}

function parseEntries(value: unknown, position: string) {
  if (!Array.isArray(value)) {
    throw new Error(`The changelog ${position} must be an array.`);
  }

  return value.map((entry, index) =>
    parseEntry(entry, `${position}[${index}]`),
  );
}

function parseRelease(value: unknown, index: number) {
  if (!isRecord(value)) {
    throw new Error(
      `The changelog release at index ${index} must be an object.`,
    );
  }

  const version = text(value.version, `release ${index} "version"`);

  if (!versionPattern.test(version)) {
    throw new Error(
      `The changelog release version "${version}" must be major.minor.patch.`,
    );
  }

  const date = text(value.date, `release ${version} "date"`);

  if (!isDate(date)) {
    throw new Error(
      `The changelog release ${version} has an invalid date "${date}".`,
    );
  }

  const entries = parseEntries(value.entries, `release ${version} entries`);

  if (entries.length === 0) {
    throw new Error(`The changelog release ${version} has no entries.`);
  }

  return { version, date, entries };
}

function parseReleases(value: unknown) {
  if (!Array.isArray(value)) {
    throw new Error("The changelog releases must be an array.");
  }

  return value.map((release, index) => parseRelease(release, index));
}

function compareVersions(left: string, right: string) {
  const [leftMajor, leftMinor, leftPatch] = left.split(".").map(Number);

  const [rightMajor, rightMinor, rightPatch] = right.split(".").map(Number);

  return (
    (leftMajor ?? 0) - (rightMajor ?? 0) ||
    (leftMinor ?? 0) - (rightMinor ?? 0) ||
    (leftPatch ?? 0) - (rightPatch ?? 0)
  );
}

export function parseChangelog(value: unknown) {
  if (!isRecord(value)) {
    throw new Error("The changelog must be an object.");
  }

  const unreleased = parseEntries(value.unreleased, "unreleased");
  const releases = parseReleases(value.releases);

  releases.forEach((release, index) => {
    const previous = releases[index - 1];

    if (previous && compareVersions(previous.version, release.version) <= 0) {
      throw new Error(
        `The changelog releases must be newest first: ${previous.version} comes before ${release.version}.`,
      );
    }
  });

  return { unreleased, releases };
}

export function latestVersion(changelog: Changelog) {
  return changelog.releases[0]?.version;
}

export function releaseEntries(changelog: Changelog, version: string) {
  const release = changelog.releases.find((item) => item.version === version);

  if (!release) {
    throw new Error(`The changelog has no release ${version}.`);
  }

  if (release.entries.length === 0) {
    throw new Error(`The changelog release ${version} has no entries.`);
  }

  return release.entries;
}

export function withRelease(
  changelog: Changelog,
  version: string,
  date: string,
) {
  if (!versionPattern.test(version)) {
    throw new Error(
      `The next version must be major.minor.patch, got "${version}".`,
    );
  }

  if (!isDate(date)) {
    throw new Error(`The release date must be YYYY-MM-DD, got "${date}".`);
  }

  if (changelog.releases.some((release) => release.version === version)) {
    throw new Error(`The changelog already has release ${version}.`);
  }

  if (changelog.unreleased.length === 0) {
    throw new Error("The changelog has no unreleased entries to release.");
  }

  return {
    unreleased: [],
    releases: [
      { version, date, entries: [...changelog.unreleased] },
      ...changelog.releases,
    ],
  };
}

export function needsChangelog(files: string[], message: string) {
  if (/\[skip changelog\]/i.test(message)) {
    return false;
  }

  return files.some((file) => {
    const normalized = file.replaceAll("\\", "/");

    if (/\.(?:test|test-utils|fixture)\.[cm]?[jt]sx?$/.test(normalized)) {
      return false;
    }

    return (
      normalized.startsWith("apps/desktop/src/") ||
      normalized.startsWith("apps/desktop/electron/") ||
      /^packages\/[^/]+\/src\//.test(normalized)
    );
  });
}

export function renderReleaseNotes(changelog: Changelog, version: string) {
  const release = changelog.releases.find((item) => item.version === version);

  if (!release) {
    throw new Error(`The changelog has no release ${version}.`);
  }

  const groups = kinds
    .map((kind) => ({
      kind,
      entries: release.entries
        .filter((entry) => entry.kind === kind)
        .map((entry) => entry.en),
    }))
    .filter((group) => group.entries.length > 0);

  const lines = [`## Veya ${version}`, "", `Released ${release.date}.`];

  for (const group of groups) {
    lines.push("", `### ${labels[group.kind]}`, "");

    for (const entry of group.entries) {
      lines.push(`- ${entry}`);
    }
  }

  lines.push(
    "",
    `**Changelog:** ${docsUrl}/changelog · [中文](${docsUrl}/zh/changelog)`,
  );

  return `${lines.join("\n")}\n`;
}
