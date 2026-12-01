import { z } from "zod";
import { eventEnvelopeSchema } from "./event.ts";
import { jsonObjectSchema, jsonValueSchema } from "./json.ts";

export const commandSchema = z.object({
  kind: z.enum(["navigate", "click", "resize", "screenshot", "perform"]),
  target: z.string().optional(),
  value: z.string().optional(),
  expect: z
    .object({
      events: z.array(z.string()).optional(),
      state: jsonObjectSchema.optional(),
    })
    .optional(),
  timeoutMs: z.number().int().positive().optional(),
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
    })
    .optional(),
});

export type ActionResult = z.infer<typeof actionResultSchema>;
