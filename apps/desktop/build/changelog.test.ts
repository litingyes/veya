import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  latestVersion,
  needsChangelog,
  parseChangelog,
  releaseEntries,
  renderReleaseNotes,
  withRelease,
} from "./changelog.ts";
import { packageManifest } from "./release.ts";

const repository = process.cwd();

function sample() {
  return parseChangelog({
    unreleased: [{ kind: "fixed", en: "Fix the thing.", zh: "修复问题。" }],
    releases: [
      {
        version: "0.1.0",
        date: "2026-12-04",
        entries: [{ kind: "added", en: "Ship it.", zh: "发布。" }],
      },
    ],
  });
}

function rawRelease(overrides: Record<string, unknown>) {
  return {
    unreleased: [],
    releases: [
      {
        version: "0.1.0",
        date: "2026-12-04",
        entries: [{ kind: "added", en: "Ship it.", zh: "发布。" }],
        ...overrides,
      },
    ],
  };
}

function rawEntry(entry: Record<string, unknown>) {
  return {
    unreleased: [],
    releases: [
      {
        version: "0.1.0",
        date: "2026-12-04",
        entries: [entry],
      },
    ],
  };
}

describe("changelog data", () => {
  it("requires both languages on every entry", () => {
    expect(() =>
      parseChangelog(rawEntry({ kind: "added", en: "Ship it." })),
    ).toThrow('"zh"');

    expect(() =>
      parseChangelog(rawEntry({ kind: "added", en: "Ship it.", zh: " " })),
    ).toThrow('"zh"');
  });

  it("rejects an unknown kind", () => {
    expect(() =>
      parseChangelog(
        rawEntry({ kind: "removed-ish", en: "Ship it.", zh: "发布。" }),
      ),
    ).toThrow("unknown kind");
  });

  it("rejects a missing unreleased array", () => {
    expect(() => parseChangelog({ releases: [] })).toThrow("unreleased");
  });

  it("rejects an invalid date", () => {
    expect(() => parseChangelog(rawRelease({ date: "2026-02-30" }))).toThrow(
      "invalid date",
    );
  });

  it("rejects a release without entries", () => {
    expect(() => parseChangelog(rawRelease({ entries: [] }))).toThrow(
      "no entries",
    );
  });

  it("rejects duplicate and out-of-order releases", () => {
    expect(() =>
      parseChangelog({
        unreleased: [],
        releases: [
          {
            version: "0.1.0",
            date: "2026-12-04",
            entries: [{ kind: "added", en: "Ship it.", zh: "发布。" }],
          },
          {
            version: "0.1.0",
            date: "2026-12-03",
            entries: [{ kind: "added", en: "Ship it.", zh: "发布。" }],
          },
        ],
      }),
    ).toThrow("newest first");
  });

  it("reads the newest version and its entries", () => {
    const changelog = sample();

    expect(latestVersion(changelog)).toBe("0.1.0");

    expect(releaseEntries(changelog, "0.1.0")).toEqual([
      { kind: "added", en: "Ship it.", zh: "发布。" },
    ]);
  });

  it("returns undefined when there are no releases", () => {
    const changelog = parseChangelog({ unreleased: [], releases: [] });

    expect(latestVersion(changelog)).toBeUndefined();

    expect(() => releaseEntries(changelog, "0.1.0")).toThrow("no release");
  });
});

describe("release preparation", () => {
  it("moves unreleased entries into a dated release", () => {
    const changelog = sample();
    const released = withRelease(changelog, "0.2.0", "2026-12-05");

    expect(released.unreleased).toEqual([]);

    expect(released.releases[0]).toEqual({
      version: "0.2.0",
      date: "2026-12-05",
      entries: [{ kind: "fixed", en: "Fix the thing.", zh: "修复问题。" }],
    });

    expect(released.releases[1]?.version).toBe("0.1.0");

    expect(changelog.unreleased).toHaveLength(1);
  });

  it("refuses an empty unreleased section", () => {
    const changelog = parseChangelog({
      unreleased: [],
      releases: [
        {
          version: "0.1.0",
          date: "2026-12-04",
          entries: [{ kind: "added", en: "Ship it.", zh: "发布。" }],
        },
      ],
    });

    expect(() => withRelease(changelog, "0.2.0", "2026-12-05")).toThrow(
      "no unreleased",
    );
  });

  it("refuses a version that already exists", () => {
    expect(() => withRelease(sample(), "0.1.0", "2026-12-05")).toThrow(
      "already",
    );
  });

  it("refuses an invalid version or date", () => {
    expect(() => withRelease(sample(), "0.2", "2026-12-05")).toThrow(
      "major.minor.patch",
    );

    expect(() => withRelease(sample(), "0.2.0", "2026-02-30")).toThrow(
      "YYYY-MM-DD",
    );
  });
});

describe("changelog gate", () => {
  it("requires an entry for visible source changes", () => {
    expect(
      needsChangelog(["apps/desktop/src/App.tsx"], "feat: add a panel"),
    ).toBe(true);

    expect(
      needsChangelog(
        ["apps/desktop/electron/main.ts"],
        "fix: close the window",
      ),
    ).toBe(true);

    expect(
      needsChangelog(["packages/hub/src/hub.ts"], "perf: batch writes"),
    ).toBe(true);

    expect(
      needsChangelog(["packages\\hub\\src\\hub.ts"], "perf: batch writes"),
    ).toBe(true);
  });

  it("ignores tests, fixtures, docs, build tooling and CI", () => {
    expect(
      needsChangelog(["packages/hub/src/hub.test.ts"], "test: cover it"),
    ).toBe(false);

    expect(
      needsChangelog(
        ["apps/desktop/src/App.fixture.tsx"],
        "test: add a fixture",
      ),
    ).toBe(false);

    expect(needsChangelog(["docs/guide/install.md"], "docs: clarify")).toBe(
      false,
    );

    expect(
      needsChangelog(["apps/desktop/build/release.ts"], "chore: build"),
    ).toBe(false);

    expect(needsChangelog([".github/workflows/ci.yml"], "ci: add a job")).toBe(
      false,
    );

    expect(needsChangelog(["apps/demo/src/App.tsx"], "test: demo")).toBe(false);
  });

  it("honours the skip marker", () => {
    expect(
      needsChangelog(
        ["packages/hub/src/hub.ts"],
        "refactor: rename\n\n[skip changelog]",
      ),
    ).toBe(false);

    expect(
      needsChangelog(
        ["packages/hub/src/hub.ts"],
        "refactor: rename\n\n[SKIP CHANGELOG]",
      ),
    ).toBe(false);
  });
});

describe("release notes", () => {
  it("renders the English entries in category order", () => {
    const changelog = parseChangelog({
      unreleased: [],
      releases: [
        {
          version: "0.2.0",
          date: "2026-12-05",
          entries: [
            { kind: "fixed", en: "Fix the thing.", zh: "修复问题。" },
            { kind: "added", en: "Ship it.", zh: "发布。" },
          ],
        },
      ],
    });

    expect(renderReleaseNotes(changelog, "0.2.0")).toBe(
      [
        "## Veya 0.2.0",
        "",
        "Released 2026-12-05.",
        "",
        "### Added",
        "",
        "- Ship it.",
        "",
        "### Fixed",
        "",
        "- Fix the thing.",
        "",
        "**Changelog:** https://litingyes.github.io/veya/changelog · [中文](https://litingyes.github.io/veya/zh/changelog)",
        "",
      ].join("\n"),
    );
  });

  it("refuses a version without a release", () => {
    expect(() => renderReleaseNotes(sample(), "0.2.0")).toThrow("no release");
  });
});

describe("repository changelog", () => {
  it("matches the app version and keeps bilingual entries", async () => {
    const [changelogText, packageText] = await Promise.all([
      readFile(path.join(repository, "docs/changelog.json"), "utf8"),
      readFile(path.join(repository, "apps/desktop/package.json"), "utf8"),
    ]);

    const changelog = parseChangelog(JSON.parse(changelogText));
    const version = packageManifest(packageText).version;

    expect(latestVersion(changelog)).toBe(version);

    expect(releaseEntries(changelog, version).length).toBeGreaterThan(0);
  });
});
