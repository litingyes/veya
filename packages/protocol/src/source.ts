import { z } from "zod";

export const sourceRefSchema = z.object({
  file: z.string().min(1),
  line: z.number().int().positive(),
  column: z.number().int().nonnegative().optional(),
});

export type SourceRef = z.infer<typeof sourceRefSchema>;

export const boundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
});

export type Bounds = z.infer<typeof boundsSchema>;

export const viewportSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  dpr: z.number().positive(),
});

export type Viewport = z.infer<typeof viewportSchema>;
