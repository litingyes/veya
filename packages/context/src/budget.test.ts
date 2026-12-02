import { describe, expect, it } from "vite-plus/test";
import { contextDocumentSchema, type ComponentNode } from "@veya/protocol";
import { byteLength, clampBudget } from "./budget.ts";
import { compileContext } from "./compile.ts";
import {
  makeEvent,
  makeInput,
  makeSignal,
  makeSnapshot,
} from "./fixtures.test-utils.ts";

const components: ComponentNode[] = Array.from({ length: 60 }, (_, index) => ({
  id: `panel.${index}`,
  type: "Panel",
  status: "mounted" as const,
  visible: true,
  source: { file: "src/App.tsx", line: index + 1 },
}));

const events = Array.from({ length: 60 }, (_, index) =>
  makeEvent({
    id: `evt_${index}`,
    seq: index,
    t: 1_000 + index,
    payload: {
      path: "dashboard.count",
      previous: index,
      current: index + 1,
    },
  }),
);

const signals = [
  makeSignal({ id: "R004-fail-0" }),
  makeSignal({ id: "R004-fail-1", evidence: { componentId: "panel.1" } }),
  makeSignal({ id: "R004-fail-2", evidence: { componentId: "panel.2" } }),
];

const snapshot = makeSnapshot({
  components,
  state: {
    dashboard: { count: 0, note: "x".repeat(2_000) },
  },
  diagnostics: {
    errors: [],
    consoleErrors: 0,
    failedRequests: [],
    slowRequests: [],
    pendingRequests: 0,
  },
});

describe("context budget", () => {
  it("clamps the requested budget", () => {
    expect(clampBudget(undefined)).toBe(8_192);
    expect(clampBudget(10)).toBe(1_024);
    expect(clampBudget(999_999)).toBe(65_536);
    expect(clampBudget(Number.NaN)).toBe(8_192);
  });

  it("measures UTF-8 bytes", () => {
    const cjk = byteLength({ label: "中" });
    const latin = byteLength({ label: "a" });

    expect(cjk - latin).toBe(2);
  });

  it("never exceeds the budget and counts what it left out", () => {
    for (const maxBytes of [1_024, 1_536, 2_048, 4_096]) {
      const document = compileContext(
        makeInput({
          snapshot,
          events,
          signals,
          maxBytes,
        }),
      );

      expect(document.budget.maxBytes).toBe(maxBytes);

      expect(document.budget.usedBytes).toBe(
        Buffer.byteLength(JSON.stringify(document)),
      );

      expect(byteLength(document)).toBeLessThanOrEqual(maxBytes);
      expect(document.budget.truncated).toBe(true);
      expect(document.omitted.components).toBeGreaterThan(0);
      expect(document.omitted.events).toBeGreaterThan(0);
      expect(document.next.length).toBeLessThanOrEqual(4);
      expect(contextDocumentSchema.safeParse(document).success).toBe(true);
    }
  });

  it("keeps a pathological page and state inside the budget", () => {
    const document = compileContext(
      makeInput({
        snapshot: makeSnapshot({
          url: `http://127.0.0.1:5173/${"中".repeat(400)}`,
          state: { dashboard: { label: "收入".repeat(1_000) } },
        }),
        maxBytes: 1_024,
      }),
    );

    expect(byteLength(document)).toBeLessThanOrEqual(1_024);
    expect(contextDocumentSchema.safeParse(document).success).toBe(true);
  });

  it("clamps an out-of-range request before compiling", () => {
    const document = compileContext(makeInput({ maxBytes: 10 }));

    expect(document.budget.maxBytes).toBe(1_024);
  });
});
