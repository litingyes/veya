import { z } from "zod";
import { jsonValueSchema } from "./json.ts";
import { sourceRefSchema } from "./source.ts";
import { VISUAL_LIMITS } from "./visual.ts";

const visualDifferenceSchema = z.object({
  kind: z.enum(["style", "geometry", "text", "missing_target"]),
  property: z.string().min(1),
  expected: jsonValueSchema,
  actual: jsonValueSchema,
});

const visualTargetReportSchema = z.object({
  target: z.string().min(1),
  status: z.enum([
    "match",
    "difference",
    "missing_live",
    "missing_reference",
    "missing_both",
  ]),
  componentId: z.string().optional(),
  source: sourceRefSchema.nullable(),
  differences: z.array(visualDifferenceSchema),
});

const visualTokenChangeSchema = z.object({
  name: z.string().min(1),
  expected: z.string(),
  actual: z.string(),
});

export const visualReportSchema = z.object({
  ok: z.boolean(),
  reference: z.string().min(1),
  viewport: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  capturedAt: z.number().int().nonnegative(),
  targets: z.array(visualTargetReportSchema).max(VISUAL_LIMITS.maxTargets),
  tokens: z.object({
    changed: z.array(visualTokenChangeSchema),
    missing: z.array(z.string()),
    extra: z.array(z.string()),
    truncated: z.boolean(),
  }),
  mismatches: z.number().int().nonnegative(),
  artifacts: z
    .object({
      live: z.string().min(1),
      reference: z.string().min(1),
    })
    .optional(),
  error: z
    .object({
      code: z.string().min(1),
      message: z.string().min(1),
    })
    .optional(),
});

export type VisualReport = z.infer<typeof visualReportSchema>;
