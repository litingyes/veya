import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { EVENT_TYPES } from "./event.ts";
import { SIGNAL_RULE_IDS } from "./rules.ts";

const documentUrl = new URL("../../../docs/protocol.md", import.meta.url);

describe("protocol reference", () => {
  it("documents every event type", async () => {
    const doc = await readFile(documentUrl, "utf8");

    const missing = EVENT_TYPES.filter((type) => !doc.includes(type));

    expect(missing).toEqual([]);
  });

  it("documents every signal rule", async () => {
    const doc = await readFile(documentUrl, "utf8");

    const missing = SIGNAL_RULE_IDS.filter((rule) => !doc.includes(rule));

    expect(missing).toEqual([]);
  });
});
