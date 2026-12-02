import { z } from "zod";
import { eventEnvelopeSchema } from "./event.ts";
import { jsonValueSchema } from "./json.ts";
import { PERFORM_LIMITS, performStepsSchema } from "./perform.ts";

export const commandSchema = z.object({
  kind: z.enum(["navigate", "click", "resize", "screenshot", "perform"]),
  target: z.string().optional(),
  value: z.string().optional(),
  steps: performStepsSchema.optional(),
  timeoutMs: z
    .number()
    .int()
    .positive()
    .max(PERFORM_LIMITS.maxTimeoutMs)
    .optional(),
});

export type Command = z.infer<typeof commandSchema>;

export const actionResultSchema = z.object({
  ok: z.boolean(),
  action: commandSchema,
  traceId: z.string().optional(),
  observed: z.array(eventEnvelopeSchema),
  stateChanges: z.array(
    z.object({
      path: z.string(),
      previous: jsonValueSchema,
      current: jsonValueSchema,
    }),
  ),
  steps: z
    .array(
      z.object({
        index: z.number().int().nonnegative(),
        kind: z.enum(["click", "expect"]),
        ok: z.boolean(),
        traceId: z.string().optional(),
        missing: z.array(z.string()).optional(),
      }),
    )
    .optional(),
  evidence: z
    .object({
      screenshotArtifactId: z.string().optional(),
      signalIds: z.array(z.string()).optional(),
    })
    .optional(),
  error: z
    .object({
      code: z.string(),
      message: z.string(),
      missing: z.array(z.string()).optional(),
      stepIndex: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export type ActionResult = z.infer<typeof actionResultSchema>;
