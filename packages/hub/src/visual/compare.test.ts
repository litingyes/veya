import { describe, expect, it } from "vite-plus/test";
import {
  type Snapshot,
  type VisualPage,
  type VisualRequest,
  visualRequestSchema,
} from "@veya/protocol";
import { compareVisual } from "./compare.ts";

const target = '[data-veya-id="dashboard.revenue"] .muted';

const snapshot: Snapshot = {
  protocolVersion: "0.1",
  sessionId: "ses_visual",
  capturedAt: 1_000,
  url: "http://127.0.0.1:5173/",
  route: "/",
  viewport: { width: 1_440, height: 900, dpr: 1 },
  components: [
    {
      id: "dashboard.revenue",
      type: "RevenueChart",
      name: "RevenueChart",
      status: "mounted",
      visible: true,
      source: { file: "src/App.tsx", line: 38, column: 5 },
    },
  ],
  state: {},
  diagnostics: {
    errors: [],
    consoleErrors: 0,
    failedRequests: [],
    slowRequests: [],
    pendingRequests: 0,
  },
  channel: { runtime: true, cdp: true },
};

function request(overrides: Partial<VisualRequest> = {}) {
  const value: VisualRequest = {
    ...visualRequestSchema.parse({
      reference: "http://127.0.0.1:5173/?reference=1",
      targets: [{ target }],
    }),
    ...overrides,
  };

  return value;
}

function page(overrides: Partial<VisualPage> = {}) {
  const value: VisualPage = {
    url: "http://127.0.0.1:5173/",
    title: "Workspace",
    viewport: { width: 1_440, height: 900, dpr: 1 },
    tokens: { "--color-muted": "#6b7280" },
    tokensTruncated: false,
    targets: [
      {
        target,
        found: true,
        bounds: { x: 10, y: 20, width: 200, height: 24 },
        styles: { color: "rgb(107, 114, 128)", "font-size": "13px" },
        componentId: "dashboard.revenue",
        source: "src/features/revenue/RevenueChart.tsx:31:7",
      },
    ],
    ...overrides,
  };

  return value;
}

function compare(
  live: VisualPage,
  reference: VisualPage,
  options: { request?: VisualRequest; snapshot?: Snapshot | null } = {},
) {
  return compareVisual({
    request: options.request ?? request(),
    live,
    reference,
    snapshot: options.snapshot === undefined ? snapshot : options.snapshot,
    artifacts: { live: "shot_1", reference: "shot_2" },
    now: 2_000,
  });
}

describe("visual comparison", () => {
  it("matches identical pages", () => {
    const report = compare(page(), page());

    expect(report.ok).toBe(true);
    expect(report.mismatches).toBe(0);
    expect(report.targets[0]?.status).toBe("match");
    expect(report.targets[0]?.differences).toEqual([]);
    expect(report.targets[0]?.componentId).toBe("dashboard.revenue");

    expect(report.targets[0]?.source?.file).toBe(
      "src/features/revenue/RevenueChart.tsx",
    );

    expect(report.artifacts).toEqual({ live: "shot_1", reference: "shot_2" });
  });

  it("reports a style, a geometry and a token difference", () => {
    const live = page({
      targets: [
        {
          target,
          found: true,
          bounds: { x: 12, y: 20, width: 200, height: 24 },
          styles: { color: "rgb(156, 163, 175)", "font-size": "13px" },
          componentId: "dashboard.revenue",
          source: "src/features/revenue/RevenueChart.tsx:31:7",
        },
      ],
      tokens: { "--color-muted": "#9ca3af", "--new-token": "1" },
    });

    const report = compare(live, page());

    expect(report.ok).toBe(false);
    expect(report.mismatches).toBe(3);

    const difference = report.targets[0]?.differences;

    expect(difference).toEqual(
      expect.arrayContaining([
        {
          kind: "style",
          property: "color",
          expected: "rgb(107, 114, 128)",
          actual: "rgb(156, 163, 175)",
        },
        { kind: "geometry", property: "x", expected: 10, actual: 12 },
      ]),
    );

    expect(report.tokens.changed).toEqual([
      { name: "--color-muted", expected: "#6b7280", actual: "#9ca3af" },
    ]);

    expect(report.tokens.extra).toEqual(["--new-token"]);
  });

  it("ignores geometry inside the tolerance", () => {
    const live = page({
      targets: [
        {
          target,
          found: true,
          bounds: { x: 10.5, y: 20, width: 200, height: 24 },
          styles: { color: "rgb(107, 114, 128)", "font-size": "13px" },
        },
      ],
    });

    expect(compare(live, page()).mismatches).toBe(0);

    const tight = compare(live, page(), {
      request: request({ tolerancePx: 0 }),
    });

    expect(tight.mismatches).toBe(1);
  });

  it("reports missing targets and falls back to the component source", () => {
    const live = page({
      targets: [{ target, found: false, styles: {} }],
    });

    const report = compare(live, page());

    expect(report.targets[0]?.status).toBe("missing_live");

    expect(report.targets[0]?.differences).toEqual([
      {
        kind: "missing_target",
        property: "target",
        expected: "present",
        actual: "missing",
      },
    ]);

    expect(report.mismatches).toBe(1);

    const bothMissing = compare(
      page({ targets: [{ target, found: false, styles: {} }] }),
      page({ targets: [{ target, found: false, styles: {} }] }),
    );

    expect(bothMissing.targets[0]?.status).toBe("missing_both");
  });

  it("compares text only when asked", () => {
    const live = page({
      targets: [
        {
          target,
          found: true,
          bounds: { x: 10, y: 20, width: 200, height: 24 },
          styles: { color: "rgb(107, 114, 128)", "font-size": "13px" },
          text: "Loading revenue…",
        },
      ],
    });

    const reference = page({
      targets: [
        {
          target,
          found: true,
          bounds: { x: 10, y: 20, width: 200, height: 24 },
          styles: { color: "rgb(107, 114, 128)", "font-size": "13px" },
          text: "Revenue unavailable",
        },
      ],
    });

    expect(compare(live, reference).mismatches).toBe(0);

    const withText = compare(live, reference, {
      request: request({
        targets: [{ target, compareText: true }],
      }),
    });

    expect(withText.targets[0]?.differences).toEqual([
      {
        kind: "text",
        property: "text",
        expected: "Revenue unavailable",
        actual: "Loading revenue…",
      },
    ]);
  });

  it("refuses to compare different viewports", () => {
    const report = compare(page(), {
      ...page(),
      viewport: { width: 1_439, height: 900, dpr: 1 },
    });

    expect(report.ok).toBe(false);
    expect(report.error?.code).toBe("viewport_mismatch");
    expect(report.targets).toEqual([]);
    expect(report.mismatches).toBe(0);
  });

  it("reports missing and changed tokens but not extra tokens", () => {
    const report = compare(
      page({ tokens: { "--new-token": "1" }, tokensTruncated: true }),
      page({ tokens: { "--color-muted": "#6b7280" } }),
    );

    expect(report.tokens.missing).toEqual(["--color-muted"]);
    expect(report.tokens.extra).toEqual(["--new-token"]);
    expect(report.tokens.truncated).toBe(true);
    expect(report.tokens.changed).toEqual([]);
    expect(report.mismatches).toBe(1);
  });
});
