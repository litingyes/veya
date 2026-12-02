import { describe, expect, it } from "vite-plus/test";
import { actionResultSchema, commandSchema } from "./action.ts";
import { PERFORM_LIMITS, performStepsSchema } from "./perform.ts";

const click = { kind: "click" as const, target: "project.create" };

const expectStep = {
  kind: "expect" as const,
  expect: {
    events: ["network.request.completed", "state.changed"],
    state: { "dashboard.projectCount": 1 },
  },
};

describe("perform steps", () => {
  it("parses a click followed by expectations", () => {
    const steps = performStepsSchema.parse([
      click,
      { kind: "expect", expect: { state: { "dashboard.dialogOpen": true } } },
      { kind: "click", target: "dialog.confirm" },
      expectStep,
    ]);

    expect(steps).toHaveLength(4);
    expect(steps[3]).toEqual(expectStep);
  });

  it("requires a click first and at least one expectation", () => {
    expect(performStepsSchema.safeParse([]).success).toBe(false);

    expect(performStepsSchema.safeParse([expectStep, click]).success).toBe(
      false,
    );

    expect(performStepsSchema.safeParse([click]).success).toBe(false);

    expect(
      performStepsSchema.safeParse([
        click,
        { kind: "expect", expect: { events: [], state: {} } },
      ]).success,
    ).toBe(false);
  });

  it("caps the list at the declared maximum", () => {
    const clicks = Array.from(
      { length: PERFORM_LIMITS.maxSteps - 2 },
      () => click,
    );

    expect(
      performStepsSchema.safeParse([click, expectStep, ...clicks]).success,
    ).toBe(true);

    expect(
      performStepsSchema.safeParse([click, expectStep, ...clicks, click])
        .success,
    ).toBe(false);
  });

  it("carries steps on a perform command", () => {
    const command = commandSchema.parse({
      kind: "perform",
      steps: [click, expectStep],
      timeoutMs: 5_000,
    });

    expect(command.steps).toHaveLength(2);

    expect(
      commandSchema.safeParse({
        kind: "perform",
        steps: [click, expectStep],
        timeoutMs: PERFORM_LIMITS.maxTimeoutMs + 1,
      }).success,
    ).toBe(false);

    expect(
      commandSchema.safeParse({ kind: "click", target: "x" }).success,
    ).toBe(true);
  });

  it("accepts per-step outcomes and a failing step index", () => {
    const result = actionResultSchema.parse({
      ok: false,
      action: { kind: "perform", steps: [click, expectStep] },
      traceId: "trc_1",
      observed: [],
      stateChanges: [],
      steps: [
        { index: 0, kind: "click", ok: true, traceId: "trc_1" },
        {
          index: 1,
          kind: "expect",
          ok: false,
          traceId: "trc_1",
          missing: ["event:signal.raised"],
        },
      ],
      error: {
        code: "expectation_timeout",
        message: "Step at index 1 expected event:signal.raised",
        missing: ["event:signal.raised"],
        stepIndex: 1,
      },
    });

    expect(result.steps?.[1]?.ok).toBe(false);
    expect(result.error?.stepIndex).toBe(1);

    expect(
      actionResultSchema.safeParse({
        ok: true,
        action: { kind: "perform", steps: [click, expectStep] },
        observed: [],
        stateChanges: [],
        error: { code: "x", message: "y", stepIndex: -1 },
      }).success,
    ).toBe(false);
  });
});
