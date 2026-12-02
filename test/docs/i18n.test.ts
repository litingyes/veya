import { readdir } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const docsRoot = path.join(process.cwd(), "docs");
const chineseRoot = path.join(docsRoot, "zh");
const englishExcluded = new Set([".vitepress", "plans", "public", "zh"]);
const chineseExcluded = new Set([".vitepress", "plans", "public"]);

async function markdownPages(root: string, excluded: Set<string>) {
  const entries = await readdir(root, {
    recursive: true,
    withFileTypes: true,
  });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) =>
      path
        .relative(root, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    )
    .filter(
      (relative) =>
        !relative.split("/").some((segment) => excluded.has(segment)),
    )
    .toSorted();
}

function missing(left: string[], right: string[]) {
  const known = new Set(right);

  return left.filter((page) => !known.has(page));
}

describe("documentation i18n", () => {
  it("has a Chinese mirror for every English page", async () => {
    const english = await markdownPages(docsRoot, englishExcluded);

    const chinese = await markdownPages(chineseRoot, chineseExcluded);

    expect(missing(english, chinese)).toEqual([]);
  });

  it("has an English page for every Chinese page", async () => {
    const english = await markdownPages(docsRoot, englishExcluded);

    const chinese = await markdownPages(chineseRoot, chineseExcluded);

    expect(missing(chinese, english)).toEqual([]);
  });

  it("has a home page in both languages", async () => {
    const english = await markdownPages(docsRoot, englishExcluded);

    const chinese = await markdownPages(chineseRoot, chineseExcluded);

    expect(english).toContain("index.md");
    expect(chinese).toContain("index.md");
  });

  it("keeps internal plans out of the public set", async () => {
    const english = await markdownPages(docsRoot, englishExcluded);

    expect(english.some((page) => page.startsWith("plans/"))).toBe(false);
  });
});
