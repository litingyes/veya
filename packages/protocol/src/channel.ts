import { z } from "zod";

export const eventSourceSchema = z.enum(["runtime", "browser", "hub"]);

export type EventSource = z.infer<typeof eventSourceSchema>;

export const channelStatusSchema = z.object({
  runtime: z.boolean(),
  cdp: z.boolean(),
});

export type ChannelStatus = z.infer<typeof channelStatusSchema>;

export const sessionChannelSchema = z.object({
  status: channelStatusSchema,
  reason: z.string().optional(),
});

export type SessionChannel = z.infer<typeof sessionChannelSchema>;
