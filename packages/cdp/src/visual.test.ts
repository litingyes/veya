import { describe, expect, it } from "vite-plus/test";
import {
  parseVisualPage,
  visualProbeExpression,
  VISUAL_DEFAULT_PROPERTIES,
} from "./visual.ts";

const page = {
  url: "http://127.0.0.1:5173/",
  title: "Workspace",
  viewport: { width: 1_440, height: 900, dpr: 1 },
  tokens: { "--color-muted": "#6b7280" },
  tokensTruncated: false,
  targets: [
    {
      target: "p.muted",
      found: true,
      bounds: { x: 0, y: 0, width: 200, height: 24 },
      styles: { color: "rgb(107, 114, 128)", "padding-top": "4px" },
      componentId: "dashboard.revenue",
      source: "src/features/revenue/RevenueChart.tsx:31:7",
      text: "Loading revenue…",
    },
  ],
};

describe("visual probe", () => {
  it("builds an expression with the target, properties and text mode", () => {
    const expression = visualProbeExpression({
      targets: [
        {
          target: "p.muted",
          properties: ["padding-top"],
          compareText: true,
        },
      ],
    });

    expect(expression).toContain('"target":"p.muted"');
    expect(expression).toContain('"properties":["padding-top"]');
    expect(expression).toContain('"compareText":true');
    expect(expression).toContain("getComputedStyle");
    expect(expression).toContain("data-veya-id");
  });

  it("fills the curated default properties", () => {
    const expression = visualProbeExpression({ targets: [{ target: "x" }] });

    for (const property of VISUAL_DEFAULT_PROPERTIES) {
      expect(expression).toContain(JSON.stringify(property));
    }
  });

  it("parses a probe page and rejects a bad one", () => {
    const parsed = parseVisualPage(page);

    expect(parsed.targets[0]?.componentId).toBe("dashboard.revenue");

    expect(parsed.targets[0]?.source).toBe(
      "src/features/revenue/RevenueChart.tsx:31:7",
    );

    expect(parsed.targets[0]?.styles["padding-top"]).toBe("4px");
    expect(parsed.targets[0]?.text).toBe("Loading revenue…");
    expect(parsed.tokens["--color-muted"]).toBe("#6b7280");

    expect(() => parseVisualPage({ url: "http://127.0.0.1:5173/" })).toThrow(
      /expected/,
    );
  });
});
