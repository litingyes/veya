import { z } from "zod";
import { eventSourceSchema } from "./channel.ts";
import { jsonObjectSchema } from "./json.ts";

export const EVENT_TYPES = [
  "session.hello",
  "session.replaced",
  "interaction.started",
  "interaction.completed",
  "state.changed",
  "network.request.started",
  "network.request.completed",
  "network.request.failed",
  "component.mounted",
  "component.unmounted",
  "error.uncaught",
  "error.console",
  "navigation.committed",
  "navigation.failed",
  "human.feedback",
  "signal.raised",
  "cdp.detached",
] as const;

export const eventTypeSchema = z.enum(EVENT_TYPES);

export type EventType = (typeof EVENT_TYPES)[number];

export const eventEnvelopeSchema = z.object({
  id: z.string().min(1),
  seq: z.number().int().nonnegative(),
  sessionId: z.string().min(1),
  traceId: z.string().min(1),
  spanId: z.string().min(1),
  parentSpanId: z.string().min(1).optional(),
  t: z.number().int().nonnegative(),
  source: eventSourceSchema,
  type: eventTypeSchema,
  payload: jsonObjectSchema,
});

export type EventEnvelope = z.infer<typeof eventEnvelopeSchema>;
