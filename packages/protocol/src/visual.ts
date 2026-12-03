import { z } from "zod";
import { boundsSchema, viewportSchema } from "./source.ts";

export const VISUAL_LIMITS = {
  maxTargets: 12,
  maxProperties: 32,
  maxTokens: 200,
  maxTextLength: 500,
  defaultViewport: { width: 1_440, height: 900 },
  minViewportWidth: 320,
  maxViewportWidth: 2_560,
  minViewportHeight: 240,
  maxViewportHeight: 1_600,
  defaultTimeoutMs: 10_000,
  minTimeoutMs: 1_000,
  maxTimeoutMs: 30_000,
  defaultTolerancePx: 1,
  maxTolerancePx: 8,
} as const;

const visualViewportSchema = z.object({
  width: z
    .number()
    .int()
    .min(VISUAL_LIMITS.minViewportWidth)
    .max(VISUAL_LIMITS.maxViewportWidth),
  height: z
    .number()
    .int()
    .min(VISUAL_LIMITS.minViewportHeight)
    .max(VISUAL_LIMITS.maxViewportHeight),
});

export const visualTargetSchema = z.object({
  target: z.string().min(1).max(200),
  properties: z
    .array(z.string().min(1).max(64))
    .min(1)
    .max(VISUAL_LIMITS.maxProperties)
    .optional(),
  compareText: z.boolean().optional(),
});

const referenceSchema = z
  .url()
  .max(2_048)
  .refine(
    (value) => value.startsWith("http://") || value.startsWith("https://"),
    { message: "The reference must be an http(s) URL" },
  );

export const visualRequestSchema = z.object({
  reference: referenceSchema,
  targets: z.array(visualTargetSchema).min(1).max(VISUAL_LIMITS.maxTargets),
  viewport: visualViewportSchema.default(() => ({
    ...VISUAL_LIMITS.defaultViewport,
  })),
  waitFor: z.string().min(1).max(500).optional(),
  timeoutMs: z
    .number()
    .int()
    .min(VISUAL_LIMITS.minTimeoutMs)
    .max(VISUAL_LIMITS.maxTimeoutMs)
    .default(VISUAL_LIMITS.defaultTimeoutMs),
  tolerancePx: z
    .number()
    .int()
    .min(0)
    .max(VISUAL_LIMITS.maxTolerancePx)
    .default(VISUAL_LIMITS.defaultTolerancePx),
});

export type VisualRequest = z.infer<typeof visualRequestSchema>;

const visualPageTargetSchema = z.object({
  target: z.string().min(1),
  found: z.boolean(),
  bounds: boundsSchema.optional(),
  styles: z.record(z.string(), z.string()),
  text: z.string().optional(),
  componentId: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
});

export const visualPageSchema = z.object({
  url: z.string().min(1),
  title: z.string().optional(),
  viewport: viewportSchema,
  tokens: z.record(z.string(), z.string()),
  tokensTruncated: z.boolean(),
  targets: z.array(visualPageTargetSchema).max(VISUAL_LIMITS.maxTargets),
});

export type VisualPage = z.infer<typeof visualPageSchema>;
