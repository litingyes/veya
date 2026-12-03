import { z } from "zod";
import { contextCapabilitiesSchema } from "./capabilities.ts";
import { channelStatusSchema } from "./channel.ts";
import { componentRoleSchema, dataStatusSchema } from "./component.ts";
import { diagnosticsSchema } from "./diagnostics.ts";
import { eventTypeSchema } from "./event.ts";
import { jsonObjectSchema, jsonValueSchema } from "./json.ts";
import { outlineNodeSchema } from "./outline.ts";
import { signalSchema } from "./signal.ts";
import { sourceRefSchema, viewportSchema } from "./source.ts";

export const contextComponentSchema = z.object({
  id: z.string().min(1),
  parentId: z.string().min(1).optional(),
  type: z.string().min(1),
  name: z.string().min(1).optional(),
  purpose: z.string().min(1).optional(),
  role: componentRoleSchema.optional(),
  status: z.enum(["mounted", "unmounted"]),
  visible: z.boolean(),
  disabled: z.boolean().optional(),
  loading: z.boolean().optional(),
  dataStatus: dataStatusSchema.optional(),
  source: sourceRefSchema.nullable(),
});

export type ContextComponent = z.infer<typeof contextComponentSchema>;

export const contextEventSchema = z.object({
  seq: z.number().int().nonnegative(),
  t: z.number().int().nonnegative(),
  type: eventTypeSchema,
  traceId: z.string().min(1),
  summary: z.string().min(1),
});

export type ContextEvent = z.infer<typeof contextEventSchema>;

const stateChangeSchema = z.object({
  path: z.string().min(1),
  previous: jsonValueSchema,
  current: jsonValueSchema,
});

const budgetSchema = z.object({
  maxBytes: z.number().int().positive(),
  usedBytes: z.number().int().nonnegative(),
  truncated: z.boolean(),
});

const pageSchema = z.object({
  capturedAt: z.number().int().nonnegative(),
  url: z.string().min(1),
  route: z.string().min(1),
  screen: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  mode: z.enum(["human", "agent", "managed"]),
  viewport: viewportSchema,
  channel: channelStatusSchema,
  probe: z
    .object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .optional(),
});

const omittedSchema = z.object({
  outline: z.number().int().nonnegative(),
  components: z.number().int().nonnegative(),
  state: z.number().int().nonnegative(),
  events: z.number().int().nonnegative(),
  signals: z.number().int().nonnegative(),
  diagnostics: z.number().int().nonnegative(),
});

const nextHintSchema = z.object({
  tool: z.string().min(1),
  arguments: jsonObjectSchema,
  reason: z.string().min(1),
});

const common = {
  protocolVersion: z.string().min(1),
  sessionId: z.string().min(1),
  cursor: z.string().min(1),
  generatedAt: z.number().int().nonnegative(),
  budget: budgetSchema,
  page: pageSchema,
  capabilities: contextCapabilitiesSchema,
  signals: z.array(signalSchema),
  omitted: omittedSchema,
  next: z.array(nextHintSchema),
};

const baselineSchema = z.object({
  ...common,
  baseline: z.literal(true),
  baselineReason: z.literal("cursor_unavailable").optional(),
  outline: z.array(outlineNodeSchema).optional(),
  components: z.array(contextComponentSchema),
  state: jsonObjectSchema,
  diagnostics: diagnosticsSchema,
  events: z.array(contextEventSchema),
});

const diffSchema = z.object({
  ...common,
  baseline: z.literal(false),
  since: z.string().min(1),
  changes: z.object({
    components: z.object({
      added: z.array(contextComponentSchema),
      removed: z.array(z.string().min(1)),
      changed: z.array(contextComponentSchema),
    }),
    state: z.array(stateChangeSchema),
    events: z.array(contextEventSchema),
  }),
});

export const contextDocumentSchema = z.discriminatedUnion("baseline", [
  baselineSchema,
  diffSchema,
]);

export type ContextDocument = z.infer<typeof contextDocumentSchema>;
