import { describe, expect, it } from "vite-plus/test";
import { type VisualReport } from "@veya/protocol";
import { makeSnapshot } from "../fixtures.test-utils.ts";
import { visualDifferences } from "./visual.ts";

const report: VisualReport = {
  ok: false,
  reference: "http://127.0.0.1:5173/?reference=1",
  viewport: { width: 1_440, height: 900 },
  capturedAt: 2_000,
  targets: [
    {
      target: '[data-veya-id="dashboard.revenue"] .muted',
      status: "difference",
      componentId: "dashboard.revenue",
      source: {
        file: "src/features/revenue/RevenueChart.tsx",
        line: 31,
        column: 7,
      },
      differences: [
        {
          kind: "style",
          property: "color",
          expected: "rgb(107, 114, 128)",
          actual: "rgb(156, 163, 175)",
        },
      ],
    },
  ],
  tokens: {
    changed: [
      {
        name: "--color-muted",
        expected: "#6b7280",
        actual: "#9ca3af",
      },
    ],
    missing: [],
    extra: [],
    truncated: false,
  },
  mismatches: 2,
  artifacts: { live: "shot_1", reference: "shot_2" },
};

describe("visual differences", () => {
  it("fails R009 for a style and a token difference with evidence", () => {
    const signals = visualDifferences({
      snapshot: makeSnapshot(),
      events: [],
      visual: report,
    });

    const failures = signals.filter((signal) => signal.status === "fail");

    expect(failures).toHaveLength(2);

    expect(failures[0]?.summary).toContain("color");
    expect(failures[0]?.summary).toContain("rgb(107, 114, 128)");
    expect(failures[0]?.evidence.componentId).toBe("dashboard.revenue");

    expect(failures[0]?.evidence.source?.file).toBe(
      "src/features/revenue/RevenueChart.tsx",
    );

    expect(failures[0]?.evidence.selector).toBe(
      '[data-veya-id="dashboard.revenue"] .muted',
    );

    expect(failures[0]?.evidence.artifactId).toBe("shot_1");
    expect(failures[0]?.detectedAt).toBe(2_000);

    expect(failures[1]?.summary).toContain("--color-muted");
    expect(failures[1]?.evidence.artifactId).toBe("shot_2");
  });

  it("passes without a comparison and after a match", () => {
    const absent = visualDifferences({
      snapshot: makeSnapshot(),
      events: [],
    });

    expect(absent[0]?.status).toBe("pass");
    expect(absent[0]?.summary).toContain("No visual comparison");

    const matched = visualDifferences({
      snapshot: makeSnapshot(),
      events: [],
      visual: {
        ...report,
        ok: true,
        targets: [
          {
            target: '[data-veya-id="dashboard.revenue"] .muted',
            status: "match",
            source: null,
            differences: [],
          },
        ],
        tokens: { changed: [], missing: [], extra: [], truncated: false },
        mismatches: 0,
      },
    });

    expect(matched[0]?.status).toBe("pass");
    expect(matched[0]?.summary).toContain("matched the reference");
  });

  it("does not turn an incomplete comparison into a failure", () => {
    const signals = visualDifferences({
      snapshot: makeSnapshot(),
      events: [],
      visual: {
        ...report,
        ok: false,
        targets: [],
        tokens: { changed: [], missing: [], extra: [], truncated: false },
        mismatches: 0,
        artifacts: undefined,
        error: {
          code: "reference_unavailable",
          message: "Could not load the reference",
        },
      },
    });

    expect(signals[0]?.status).toBe("pass");
    expect(signals[0]?.summary).toContain("reference_unavailable");
  });
});
