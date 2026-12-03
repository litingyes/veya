import { z } from "zod";
import { sessionChannelSchema } from "./channel.ts";
import { viewportSchema } from "./source.ts";

export {
  contextCapabilitiesSchema,
  type ContextCapabilities,
} from "./capabilities.ts";

export const sessionSchema = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  route: z.string().min(1),
  title: z.string().optional(),
  mode: z.enum(["human", "agent", "managed"]),
  origin: z.enum(["host", "runtime"]).optional(),
  channel: sessionChannelSchema,
  viewport: viewportSchema,
  startedAt: z.number().int().nonnegative(),
});

export type Session = z.infer<typeof sessionSchema>;
