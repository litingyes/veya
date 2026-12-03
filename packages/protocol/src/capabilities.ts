import { z } from "zod";

export const contextCapabilitiesSchema = z.object({
  evidence: z.enum(["black-box", "white-box"]),
  runtime: z.boolean(),
  cdp: z.boolean(),
  components: z.boolean(),
  state: z.boolean(),
  source: z.boolean(),
  outline: z.boolean(),
});

export type ContextCapabilities = z.infer<typeof contextCapabilitiesSchema>;
