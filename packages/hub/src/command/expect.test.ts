import { describe, expect, it } from "vite-plus/test";
import { type EventEnvelope } from "@veya/protocol";
import { evaluateExpectation, readState } from "./expect.ts";

const event: EventEnvelope = {
  id: "evt_1",
  seq: 0,
  sessionId: "ses_expect",
  traceId: "trc_1",
  spanId: "spn_1",
  t: 1_000,
  source: "runtime",
  type: "state.changed",
  payload: {
    path: "dashboard.projectCount",
    previous: 0,
    current: 1,
  },
};

describe("expectations", () => {
  it("matches nested state whatever the key order", () => {
    const { missing } = evaluateExpectation({
      events: [event],
      state: {
        dashboard: {
          totals: { revenue: 12, cost: 3 },
          projects: ["Atlas", "Borealis"],
        },
      },
      expect: {
        events: ["state.changed"],
        state: {
          "dashboard.totals": { cost: 3, revenue: 12 },
          "dashboard.projects": ["Atlas", "Borealis"],
        },
      },
    });

    expect(missing).toEqual([]);
  });

  it("names every missing event and state path", () => {
    const { missing } = evaluateExpectation({
      events: [event],
      state: { dashboard: { projectCount: 2 } },
      expect: {
        events: ["state.changed", "network.request.completed"],
        state: {
          "dashboard.projectCount": 1,
          "dashboard.dialogOpen": true,
        },
      },
    });

    expect(missing).toEqual([
      "event:network.request.completed",
      "state:dashboard.projectCount",
      "state:dashboard.dialogOpen",
    ]);
  });

  it("reads a state path that does not exist as null", () => {
    expect(readState({ dashboard: { projectCount: 0 } }, "dashboard")).toEqual({
      projectCount: 0,
    });

    expect(
      readState({ dashboard: { projectCount: 0 } }, "dashboard.owner"),
    ).toBe(null);

    expect(readState({ dashboard: null }, "dashboard.projectCount")).toBe(null);
  });

  it("keeps an absent expectation empty", () => {
    expect(evaluateExpectation({ events: [], state: {} })).toEqual({
      missing: [],
    });
  });
});
