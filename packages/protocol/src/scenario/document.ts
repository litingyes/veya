import { z } from "zod";
import { PERFORM_LIMITS, expectationSchema } from "../perform.ts";

export const SCENARIO_LIMITS = {
  maxSteps: 24,
  maxScreenshots: 12,
  maxClickGroupSteps: PERFORM_LIMITS.maxSteps,
  maxNameLength: 120,
  maxDescriptionLength: 500,
  minTimeoutMs: 1_000,
  defaultTimeoutMs: 10_000,
  maxTimeoutMs: 60_000,
  minResizeWidth: 320,
  maxResizeWidth: 2_560,
  minResizeHeight: 240,
  maxResizeHeight: 1_600,
} as const;

export const SCENARIO_STEP_KINDS = [
  "navigate",
  "resize",
  "click",
  "expect",
  "screenshot",
] as const;

const httpUrlSchema = z
  .url()
  .max(2_048)
  .refine(
    (value) => value.startsWith("http://") || value.startsWith("https://"),
    { message: "A navigate step needs an http(s) URL" },
  );

const navigateStepSchema = z.object({
  kind: z.literal("navigate"),
  url: httpUrlSchema,
});

const resizeStepSchema = z.object({
  kind: z.literal("resize"),
  width: z
    .number()
    .int()
    .min(SCENARIO_LIMITS.minResizeWidth)
    .max(SCENARIO_LIMITS.maxResizeWidth),
  height: z
    .number()
    .int()
    .min(SCENARIO_LIMITS.minResizeHeight)
    .max(SCENARIO_LIMITS.maxResizeHeight),
});

const clickStepSchema = z.object({
  kind: z.literal("click"),
  target: z.string().min(1).max(200),
});

const expectStepSchema = z.object({
  kind: z.literal("expect"),
  expect: expectationSchema,
});

const screenshotStepSchema = z.object({
  kind: z.literal("screenshot"),
  label: z.string().min(1).max(80).optional(),
});

const scenarioStepSchema = z.discriminatedUnion("kind", [
  navigateStepSchema,
  resizeStepSchema,
  clickStepSchema,
  expectStepSchema,
  screenshotStepSchema,
]);

function issue(context: z.RefinementCtx, index: number, message: string) {
  context.addIssue({ code: "custom", message, path: [index] });
}

export const scenarioStepsSchema = z
  .array(scenarioStepSchema)
  .min(1)
  .max(SCENARIO_LIMITS.maxSteps)
  .superRefine((steps, context) => {
    let clickIndex = -1;
    let verified = false;
    let groupSize = 0;
    let screenshots = 0;

    steps.forEach((step, index) => {
      if (step.kind === "screenshot") {
        screenshots += 1;

        if (screenshots > SCENARIO_LIMITS.maxScreenshots) {
          issue(
            context,
            index,
            `A scenario captures at most ${SCENARIO_LIMITS.maxScreenshots} screenshots`,
          );
        }
      }

      if (step.kind === "expect" && clickIndex < 0) {
        issue(context, index, "An expect step needs a preceding click");

        return;
      }

      if (step.kind === "click") {
        if (clickIndex >= 0 && !verified) {
          issue(
            context,
            clickIndex,
            "A click needs an expect step before the next click or capture",
          );
        }

        clickIndex = index;

        verified = false;

        groupSize = 1;

        return;
      }

      if (step.kind === "expect") {
        const checks =
          (step.expect.events?.length ?? 0) +
          Object.keys(step.expect.state ?? {}).length;

        if (checks === 0) {
          issue(context, index, "An expect step needs events or state");
        }

        verified = true;

        groupSize += 1;

        if (groupSize > SCENARIO_LIMITS.maxClickGroupSteps) {
          issue(
            context,
            index,
            `A click and its expectations hold at most ${SCENARIO_LIMITS.maxClickGroupSteps} steps`,
          );
        }

        return;
      }

      if (clickIndex >= 0 && !verified) {
        issue(
          context,
          clickIndex,
          "A click needs an expect step before the next click or capture",
        );
      }

      clickIndex = -1;

      verified = false;

      groupSize = 0;
    });

    if (clickIndex >= 0 && !verified) {
      issue(
        context,
        clickIndex,
        "A click needs an expect step before the next click or capture",
      );
    }
  });

export const scenarioSchema = z.object({
  name: z.string().trim().min(1).max(SCENARIO_LIMITS.maxNameLength),
  description: z
    .string()
    .trim()
    .max(SCENARIO_LIMITS.maxDescriptionLength)
    .optional(),
  timeoutMs: z
    .number()
    .int()
    .min(SCENARIO_LIMITS.minTimeoutMs)
    .max(SCENARIO_LIMITS.maxTimeoutMs)
    .default(SCENARIO_LIMITS.defaultTimeoutMs),
  steps: scenarioStepsSchema,
});

export type Scenario = z.infer<typeof scenarioSchema>;

export type ScenarioStep = z.infer<typeof scenarioStepSchema>;
