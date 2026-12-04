import { z } from "zod";
import { jsonObjectSchema } from "./json.ts";

export const PERFORM_LIMITS = {
  maxSteps: 12,
  defaultTimeoutMs: 5_000,
  maxTimeoutMs: 60_000,
} as const;

export const expectationSchema = z.object({
  events: z.array(z.string().min(1)).optional(),
  state: jsonObjectSchema.optional(),
});

export type Expectation = z.infer<typeof expectationSchema>;

const clickStepSchema = z.object({
  kind: z.literal("click"),
  target: z.string().min(1),
});

const expectStepSchema = z.object({
  kind: z.literal("expect"),
  expect: expectationSchema,
});

const stepSchema = z.discriminatedUnion("kind", [
  clickStepSchema,
  expectStepSchema,
]);

export type PerformStep = z.infer<typeof stepSchema>;

function hasCheck(step: PerformStep) {
  return (
    step.kind !== "expect" ||
    (step.expect.events?.length ?? 0) > 0 ||
    Object.keys(step.expect.state ?? {}).length > 0
  );
}

export const performStepsSchema = z
  .array(stepSchema)
  .min(1)
  .max(PERFORM_LIMITS.maxSteps)
  .refine((steps) => steps[0]?.kind === "click", {
    message: "A perform list starts with a click step",
  })
  .refine((steps) => steps.some((step) => step.kind === "expect"), {
    message: "A perform list needs at least one expect step",
  })
  .refine((steps) => steps.every(hasCheck), {
    message: "An expect step needs events or state",
  });
