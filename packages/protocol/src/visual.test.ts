import { describe, expect, it } from "vite-plus/test";
import {
  VISUAL_LIMITS,
  visualPageSchema,
  visualRequestSchema,
} from "./visual.ts";
import { visualReportSchema } from "./visual-report.ts";

const page = {
  url: "http://127.0.0.1:5173/",
  title: "Workspace",
  viewport: { width: 1_440, height: 900, dpr: 1 },
  tokens: { "--color-muted": "#6b7280" },
  tokensTruncated: false,
  targets: [
    {
      target: '[data-veya-id="dashboard.revenue"] .muted',
      found: true,
      bounds: { x: 10, y: 20, width: 200, height: 24 },
      styles: { color: "rgb(107, 114, 128)" },
      componentId: "dashboard.revenue",
      source: "src/App.tsx:38:5",
    },
  ],
};

const report = {
  ok: false,
  reference: "http://127.0.0.1:5173/?reference=1",
  viewport: { width: 1_440, height: 900 },
  capturedAt: 1_000,
  targets: [
    {
      target: '[data-veya-id="dashboard.revenue"] .muted',
      status: "difference" as const,
      componentId: "dashboard.revenue",
      source: { file: "src/App.tsx", line: 38, column: 5 },
      differences: [
        {
          kind: "style" as const,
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

describe("visual protocol", () => {
  it("fills the request defaults", () => {
    const request = visualRequestSchema.parse({
      reference: "http://127.0.0.1:5173/?reference=1",
      targets: [{ target: "dashboard.revenue" }],
    });

    expect(request.viewport).toEqual(VISUAL_LIMITS.defaultViewport);
    expect(request.timeoutMs).toBe(VISUAL_LIMITS.defaultTimeoutMs);
    expect(request.tolerancePx).toBe(VISUAL_LIMITS.defaultTolerancePx);
    expect(request.targets).toHaveLength(1);
  });

  it("rejects non-http references, empty targets and bad limits", () => {
    expect(
      visualRequestSchema.safeParse({
        reference: "file:///tmp/design.html",
        targets: [{ target: "x" }],
      }).success,
    ).toBe(false);

    expect(
      visualRequestSchema.safeParse({
        reference: "http://127.0.0.1:5173/",
        targets: [],
      }).success,
    ).toBe(false);

    expect(
      visualRequestSchema.safeParse({
        reference: "http://127.0.0.1:5173/",
        targets: [{ target: "x" }],
        timeoutMs: VISUAL_LIMITS.maxTimeoutMs + 1,
      }).success,
    ).toBe(false);

    expect(
      visualRequestSchema.safeParse({
        reference: "http://127.0.0.1:5173/",
        targets: [{ target: "x" }],
        tolerancePx: VISUAL_LIMITS.maxTolerancePx + 1,
      }).success,
    ).toBe(false);
  });

  it("caps targets and properties", () => {
    const target = { target: "x" };

    const targets = Array.from(
      { length: VISUAL_LIMITS.maxTargets },
      () => target,
    );

    expect(
      visualRequestSchema.safeParse({
        reference: "http://127.0.0.1:5173/",
        targets,
      }).success,
    ).toBe(true);

    expect(
      visualRequestSchema.safeParse({
        reference: "http://127.0.0.1:5173/",
        targets: [...targets, target],
      }).success,
    ).toBe(false);

    expect(
      visualRequestSchema.safeParse({
        reference: "http://127.0.0.1:5173/",
        targets: [
          {
            target: "x",
            properties: Array.from(
              { length: VISUAL_LIMITS.maxProperties + 1 },
              () => "color",
            ),
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("parses a probe page and a report", () => {
    const parsedPage = visualPageSchema.parse(page);

    expect(parsedPage.tokens["--color-muted"]).toBe("#6b7280");
    expect(parsedPage.targets[0]?.bounds?.width).toBe(200);

    const parsedReport = visualReportSchema.parse(report);

    expect(parsedReport.ok).toBe(false);
    expect(parsedReport.mismatches).toBe(2);
    expect(parsedReport.targets[0]?.differences[0]?.property).toBe("color");
    expect(parsedReport.tokens.changed[0]?.name).toBe("--color-muted");
    expect(parsedReport.artifacts?.live).toBe("shot_1");
  });

  it("allows an error report without artifacts", () => {
    const parsed = visualReportSchema.parse({
      ...report,
      ok: false,
      targets: [],
      tokens: { changed: [], missing: [], extra: [], truncated: false },
      mismatches: 0,
      artifacts: undefined,
      error: { code: "reference_unavailable", message: "Could not load" },
    });

    expect(parsed.error?.code).toBe("reference_unavailable");
    expect(parsed.artifacts).toBeUndefined();
  });
});
