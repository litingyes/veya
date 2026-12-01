import { z } from "zod";
import { sourceRefSchema } from "./source.ts";
import { SIGNAL_RULE_IDS } from "./rules.ts";

export const signalRuleIdSchema = z.enum(SIGNAL_RULE_IDS);

export const signalSeveritySchema = z.enum([
  "critical",
  "high",
  "medium",
  "low",
]);

export type SignalSeverity = z.infer<typeof signalSeveritySchema>;

export const signalSchema = z.object({
  id: z.string().min(1),
  rule: signalRuleIdSchema,
  severity: signalSeveritySchema,
  status: z.enum(["pass", "fail"]),
  title: z.string().min(1),
  summary: z.string().min(1),
  fixHint: z.string().min(1),
  detectedAt: z.number().int().nonnegative(),
  evidence: z.object({
    traceId: z.string().optional(),
    componentId: z.string().optional(),
    source: sourceRefSchema.optional(),
    requestId: z.string().optional(),
    artifactId: z.string().optional(),
    selector: z.string().optional(),
  }),
});

export type Signal = z.infer<typeof signalSchema>;
