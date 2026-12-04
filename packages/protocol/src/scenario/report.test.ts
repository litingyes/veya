import { describe, expect, it } from "vite-plus/test";
import { scenarioReportSchema } from "./report.ts";

const report = {
  ok: false,
  name: "Create a project",
  sessionId: "ses_1",
  startedAt: 1_000,
  finishedAt: 1_400,
  steps: [
    { index: 0, kind: "navigate", ok: true },
    { index: 1, kind: "click", ok: true, traceId: "trc_1" },
    { index: 2, kind: "expect", ok: true, traceId: "trc_1" },
    {
      index: 3,
      kind: "screenshot",
      ok: true,
      artifactId: "shot_1",
      label: "dialog",
    },
    {
      index: 4,
      kind: "expect",
      ok: false,
      missing: ["state:dashboard.projectCount"],
      error: { code: "expectation_timeout", message: "Expected it" },
    },
  ],
  error: {
    code: "expectation_timeout",
    message: "Expected state:dashboard.projectCount but never observed it",
    stepIndex: 4,
    missing: ["state:dashboard.projectCount"],
  },
};

describe("scenario report", () => {
  it("parses a report with step evidence", () => {
    expect(scenarioReportSchema.parse(report)).toMatchObject({
      ok: false,
      error: { stepIndex: 4 },
    });
  });

  it("rejects an unknown step kind or a missing name", () => {
    expect(
      scenarioReportSchema.safeParse({
        ...report,
        steps: [{ index: 0, kind: "wait", ok: true }],
      }).success,
    ).toBe(false);

    expect(
      scenarioReportSchema.safeParse({ ...report, name: "" }).success,
    ).toBe(false);
  });
});
