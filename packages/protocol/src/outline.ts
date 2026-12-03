import { z } from "zod";
import { boundsSchema } from "./source.ts";

export const OUTLINE_LIMITS = {
  defaultElements: 80,
  maxElements: 200,
  text: 80,
} as const;

export const outlineStateSchema = z.object({
  visible: z.boolean(),
  disabled: z.boolean().optional(),
  checked: z.boolean().optional(),
  expanded: z.boolean().optional(),
  selected: z.boolean().optional(),
  focused: z.boolean().optional(),
  required: z.boolean().optional(),
  readonly: z.boolean().optional(),
});

export type OutlineState = z.infer<typeof outlineStateSchema>;

export const outlineNodeSchema = z.object({
  ref: z.string().min(1),
  tag: z.string().min(1),
  role: z.string().min(1),
  name: z.string().min(1).optional(),
  text: z.string().min(1).optional(),
  href: z.string().min(1).optional(),
  selector: z.string().min(1),
  bounds: boundsSchema,
  state: outlineStateSchema.optional(),
});

export type OutlineNode = z.infer<typeof outlineNodeSchema>;
