import { z } from "zod";
import { SCENARIO_LIMITS, SCENARIO_STEP_KINDS } from "./document.ts";

const scenarioErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  stepIndex: z.number().int().nonnegative().optional(),
  missing: z.array(z.string()).optional(),
});

const scenarioStepReportSchema = z.object({
  index: z.number().int().nonnegative(),
  kind: z.enum(SCENARIO_STEP_KINDS),
  ok: z.boolean(),
  traceId: z.string().optional(),
  artifactId: z.string().optional(),
  label: z.string().optional(),
  missing: z.array(z.string()).optional(),
  error: z
    .object({
      code: z.string().min(1),
      message: z.string().min(1),
    })
    .optional(),
});

export const scenarioReportSchema = z.object({
  ok: z.boolean(),
  name: z.string().min(1),
  sessionId: z.string().min(1),
  startedAt: z.number().int().nonnegative(),
  finishedAt: z.number().int().nonnegative(),
  steps: z.array(scenarioStepReportSchema).max(SCENARIO_LIMITS.maxSteps),
  error: scenarioErrorSchema.optional(),
});

export type ScenarioStepReport = z.infer<typeof scenarioStepReportSchema>;

export type ScenarioReport = z.infer<typeof scenarioReportSchema>;
