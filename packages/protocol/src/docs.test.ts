import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { EVENT_TYPES } from "./event.ts";
import { SIGNAL_RULE_IDS } from "./rules.ts";

const documentPath = path.join(process.cwd(), "docs", "protocol.md");

const chineseDocumentPath = path.join(
  process.cwd(),
  "docs",
  "zh",
  "protocol.md",
);

describe("protocol reference", () => {
  it("documents every event type", async () => {
    const doc = await readFile(documentPath, "utf8");

    const missing = EVENT_TYPES.filter((type) => !doc.includes(type));

    expect(missing).toEqual([]);
  });

  it("documents every signal rule", async () => {
    const doc = await readFile(documentPath, "utf8");

    const missing = SIGNAL_RULE_IDS.filter((rule) => !doc.includes(rule));

    expect(missing).toEqual([]);
  });

  it("documents every event type in Chinese", async () => {
    const doc = await readFile(chineseDocumentPath, "utf8");

    const missing = EVENT_TYPES.filter((type) => !doc.includes(type));

    expect(missing).toEqual([]);
  });

  it("documents every signal rule in Chinese", async () => {
    const doc = await readFile(chineseDocumentPath, "utf8");

    const missing = SIGNAL_RULE_IDS.filter((rule) => !doc.includes(rule));

    expect(missing).toEqual([]);
  });
});
