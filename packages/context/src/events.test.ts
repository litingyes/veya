import { describe, expect, it } from "vite-plus/test";
import { EVENT_TYPES, type JsonObject } from "@veya/protocol";
import { summarizeEvent } from "./events.ts";
import { makeEvent } from "./fixtures.test-utils.ts";

const payload: JsonObject = {
  message: "boom",
  url: "/api/revenue",
  method: "GET",
  status: 500,
  durationMs: 12,
  path: "dashboard.projectCount",
  previous: 0,
  current: 1,
  route: "/",
  componentId: "dashboard.revenue",
  label: "Create project",
  kind: "click",
  outcome: "ok",
  level: "error",
  from: "/",
  to: "/settings",
  target: "project.create",
  note: "slow",
  rule: "R004",
  signalId: "R004-fail-0",
  severity: "high",
  reason: "devtools",
  type: "RevenueChart",
  previousSessionId: "ses_old",
};

describe("event summaries", () => {
  it("summarises every protocol event type", () => {
    for (const type of EVENT_TYPES) {
      const summary = summarizeEvent(
        makeEvent({ id: `evt_${type}`, type, payload }),
      ).summary;

      expect(summary.length).toBeGreaterThan(0);
      expect(summary.length).toBeLessThanOrEqual(160);
    }
  });

  it("keeps the causal fields on the brief", () => {
    const event = makeEvent({ seq: 7, traceId: "trc_7", payload });

    expect(summarizeEvent(event)).toMatchObject({
      seq: 7,
      t: 2_000,
      type: "state.changed",
      traceId: "trc_7",
    });
  });

  it("names the value transition of a state change", () => {
    const event = makeEvent({
      type: "state.changed",
      payload: {
        path: "dashboard.dialogOpen",
        previous: false,
        current: true,
      },
    });

    expect(summarizeEvent(event).summary).toBe(
      "dashboard.dialogOpen: false → true",
    );
  });

  it("truncates a pathological message", () => {
    const summary = summarizeEvent(
      makeEvent({
        type: "error.console",
        payload: { level: "error", message: "x".repeat(500) },
      }),
    ).summary;

    expect(summary.length).toBeLessThanOrEqual(160);
    expect(summary.endsWith("…")).toBe(true);
  });
});
