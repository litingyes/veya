import { describe, expect, it } from "vite-plus/test";
import { type Signal, type SignalRuleId } from "@veya/protocol";
import { evaluateSignals } from "./evaluate.ts";
import { makeEvent, makeSnapshot } from "./fixtures.test-utils.ts";
import { type LayoutProbe } from "./types.ts";

function failuresOf(signals: Signal[], rule: SignalRuleId) {
  return signals.filter(
    (signal) => signal.rule === rule && signal.status === "fail",
  );
}

const failedRequest = {
  requestId: "req_1",
  url: "/api/revenue",
  method: "GET",
  status: 500,
  durationMs: 820,
};

const revenue = {
  id: "dashboard.revenue",
  type: "RevenueChart",
  name: "RevenueChart",
  status: "mounted" as const,
  visible: true,
  loading: true,
  dataStatus: "loading" as const,
  source: { file: "src/features/revenue/RevenueChart.tsx", line: 35 },
};

describe("evaluateSignals", () => {
  it("passes every rule on a clean session", () => {
    const signals = evaluateSignals({
      snapshot: makeSnapshot(),
      events: [],
    });

    expect(signals).toHaveLength(9);
    expect(signals.every((signal) => signal.status === "pass")).toBe(true);
  });

  it("reports an uncaught error with its component source", () => {
    const signals = evaluateSignals({
      snapshot: makeSnapshot({ components: [revenue] }),
      events: [
        makeEvent("error.uncaught", {
          message: "chart exploded",
          componentId: "dashboard.revenue",
        }),
      ],
    });

    const [failure] = failuresOf(signals, "R001");

    expect(failure?.summary).toBe("chart exploded");
    expect(failure?.severity).toBe("critical");

    expect(failure?.evidence.source?.file).toBe(
      "src/features/revenue/RevenueChart.tsx",
    );
  });

  it("reports a failed request with its request id", () => {
    const signals = evaluateSignals({
      snapshot: makeSnapshot({
        diagnostics: {
          errors: [],
          consoleErrors: 0,
          failedRequests: [failedRequest],
          slowRequests: [],
          pendingRequests: 0,
        },
      }),
      events: [],
    });

    const [failure] = failuresOf(signals, "R003");

    expect(failure?.evidence.requestId).toBe("req_1");
    expect(failure?.summary).toContain("/api/revenue");
  });

  it("reports a component stuck behind the failed request", () => {
    const signals = evaluateSignals({
      snapshot: makeSnapshot({
        components: [revenue],
        diagnostics: {
          errors: [],
          consoleErrors: 0,
          failedRequests: [failedRequest],
          slowRequests: [],
          pendingRequests: 0,
        },
      }),
      events: [],
    });

    const [failure] = failuresOf(signals, "R004");

    expect(failure?.evidence.componentId).toBe("dashboard.revenue");
    expect(failure?.evidence.source?.line).toBe(35);
    expect(failure?.evidence.requestId).toBe("req_1");
  });

  it("reports horizontal overflow at a narrow viewport", () => {
    const probes: LayoutProbe = {
      overflow: {
        viewport: { width: 390, height: 844 },
        scrollWidth: 932,
        innerWidth: 390,
        artifactId: "art_1",
      },
    };

    const signals = evaluateSignals({
      snapshot: makeSnapshot(),
      events: [],
      probes,
    });

    const [failure] = failuresOf(signals, "R005");

    expect(failure?.summary).toContain("390px");
    expect(failure?.evidence.artifactId).toBe("art_1");
  });

  it("ignores overflow inside the one pixel tolerance", () => {
    const probes: LayoutProbe = {
      overflow: {
        viewport: { width: 1440, height: 900 },
        scrollWidth: 1440,
        innerWidth: 1440,
      },
    };

    const signals = evaluateSignals({
      snapshot: makeSnapshot(),
      events: [],
      probes,
    });

    expect(failuresOf(signals, "R005")).toEqual([]);
  });

  it("reports an unnamed control and a low contrast pair", () => {
    const probes: LayoutProbe = {
      unnamedControls: [{ role: "button", name: "" }],
      contrast: [
        {
          selector: ".muted",
          ratio: 2.8,
          foreground: "rgb(153, 153, 153)",
          background: "rgb(255, 255, 255)",
        },
      ],
    };

    const signals = evaluateSignals({
      snapshot: makeSnapshot(),
      events: [],
      probes,
    });

    expect(failuresOf(signals, "R006")).toHaveLength(1);
    expect(failuresOf(signals, "R007")[0]?.summary).toContain("2.80");
  });

  it("reports a component without a source location", () => {
    const signals = evaluateSignals({
      snapshot: makeSnapshot({
        components: [{ ...revenue, id: "bare", source: null, loading: false }],
      }),
      events: [],
    });

    const [failure] = failuresOf(signals, "R008");

    expect(failure?.evidence.componentId).toBe("bare");
  });
});

describe("black-box applicability", () => {
  it("marks runtime-only rules as not applicable", () => {
    const signals = evaluateSignals({
      snapshot: makeSnapshot({ channel: { runtime: false, cdp: true } }),
      events: [],
    });

    const runtimeOnly = signals.filter(
      (signal) => signal.rule === "R004" || signal.rule === "R008",
    );

    expect(runtimeOnly).toHaveLength(2);

    expect(
      runtimeOnly.every(
        (signal) =>
          signal.status === "pass" &&
          signal.summary.includes("no Veya runtime"),
      ),
    ).toBe(true);
  });
});
