import { describe, expect, it } from "vite-plus/test";
import {
  SCENARIO_LIMITS,
  SCENARIO_STEP_KINDS,
  scenarioSchema,
  scenarioStepsSchema,
} from "./document.ts";

const click = { kind: "click" as const, target: "project.create" };

const expectStep = {
  kind: "expect" as const,
  expect: { state: { "dashboard.dialogOpen": true } },
};

describe("scenario document", () => {
  it("accepts every step kind and defaults the timeout", () => {
    const scenario = scenarioSchema.parse({
      name: "Create a project",
      description: "Open the dialog, confirm it and capture the state.",
      steps: [
        { kind: "navigate", url: "http://127.0.0.1:5173/" },
        { kind: "resize", width: 1_280, height: 800 },
        click,
        expectStep,
        { kind: "screenshot", label: "dialog-open" },
        click,
        { kind: "expect", expect: { events: ["network.request.completed"] } },
        { kind: "screenshot" },
      ],
    });

    expect(scenario.timeoutMs).toBe(SCENARIO_LIMITS.defaultTimeoutMs);

    expect(scenario.steps.map((step) => step.kind)).toEqual([
      "navigate",
      "resize",
      "click",
      "expect",
      "screenshot",
      "click",
      "expect",
      "screenshot",
    ]);
  });

  it("allows a document without a click and rejects an unverified click", () => {
    expect(
      scenarioSchema.safeParse({
        name: "capture",
        steps: [
          { kind: "navigate", url: "http://127.0.0.1:5173/" },
          { kind: "screenshot" },
        ],
      }).success,
    ).toBe(true);

    expect(
      scenarioSchema.safeParse({
        name: "unverified",
        steps: [click],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "unverified",
        steps: [click, { kind: "screenshot" }],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "unverified",
        steps: [click, click, expectStep],
      }).success,
    ).toBe(false);
  });

  it("rejects an expectation without a click", () => {
    expect(
      scenarioSchema.safeParse({
        name: "orphan",
        steps: [expectStep],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "orphan",
        steps: [click, expectStep, { kind: "screenshot" }, expectStep],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "empty",
        steps: [click, { kind: "expect", expect: {} }],
      }).success,
    ).toBe(false);
  });

  it("bounds steps, screenshots, click groups and timeouts", () => {
    const resize = { kind: "resize" as const, width: 1_280, height: 800 };

    expect(scenarioStepsSchema.safeParse([]).success).toBe(false);

    expect(
      scenarioStepsSchema.safeParse(
        Array.from({ length: SCENARIO_LIMITS.maxSteps + 1 }, () => resize),
      ).success,
    ).toBe(false);

    expect(
      scenarioStepsSchema.safeParse(
        Array.from({ length: SCENARIO_LIMITS.maxScreenshots + 1 }, () => ({
          kind: "screenshot" as const,
        })),
      ).success,
    ).toBe(false);

    expect(
      scenarioStepsSchema.safeParse([
        click,
        ...Array.from(
          { length: SCENARIO_LIMITS.maxClickGroupSteps - 1 },
          () => expectStep,
        ),
      ]).success,
    ).toBe(true);

    expect(
      scenarioStepsSchema.safeParse([
        click,
        ...Array.from(
          { length: SCENARIO_LIMITS.maxClickGroupSteps },
          () => expectStep,
        ),
      ]).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "slow",
        timeoutMs: SCENARIO_LIMITS.maxTimeoutMs + 1,
        steps: [click, expectStep],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "fast",
        timeoutMs: SCENARIO_LIMITS.minTimeoutMs - 1,
        steps: [click, expectStep],
      }).success,
    ).toBe(false);
  });

  it("requires an http(s) navigate URL and a non-empty name", () => {
    expect(
      scenarioSchema.safeParse({
        name: "",
        steps: [click, expectStep],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "file",
        steps: [{ kind: "navigate", url: "file:///tmp/page.html" }],
      }).success,
    ).toBe(false);

    expect(
      scenarioSchema.safeParse({
        name: "resize",
        steps: [{ kind: "resize", width: 100, height: 100 }],
      }).success,
    ).toBe(false);
  });

  it("lists the step kinds the docs must cover", () => {
    expect(SCENARIO_STEP_KINDS).toEqual([
      "navigate",
      "resize",
      "click",
      "expect",
      "screenshot",
    ]);
  });
});
