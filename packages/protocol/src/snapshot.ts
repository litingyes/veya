import { z } from "zod";
import { componentNodeSchema } from "./component.ts";
import { diagnosticsSchema } from "./diagnostics.ts";
import { jsonObjectSchema } from "./json.ts";
import { viewportSchema } from "./source.ts";
import { channelStatusSchema } from "./channel.ts";

export const snapshotSchema = z.object({
  protocolVersion: z.string().min(1),
  sessionId: z.string().min(1),
  capturedAt: z.number().int().nonnegative(),
  url: z.string().min(1),
  route: z.string().min(1),
  screen: z.string().optional(),
  viewport: viewportSchema,
  components: z.array(componentNodeSchema),
  state: jsonObjectSchema,
  diagnostics: diagnosticsSchema,
  channel: channelStatusSchema,
});

export type Snapshot = z.infer<typeof snapshotSchema>;
