import { z } from "zod";

export const networkFailureSchema = z.object({
  requestId: z.string().min(1),
  url: z.string().min(1),
  method: z.string().min(1),
  status: z.number().int().optional(),
  durationMs: z.number().nonnegative(),
  message: z.string().optional(),
});

export type NetworkFailure = z.infer<typeof networkFailureSchema>;

export const diagnosticsSchema = z.object({
  errors: z.array(
    z.object({
      message: z.string(),
      componentId: z.string().optional(),
      traceId: z.string().optional(),
      t: z.number().int().nonnegative(),
    }),
  ),
  consoleErrors: z.number().int().nonnegative(),
  failedRequests: z.array(networkFailureSchema),
  slowRequests: z.array(networkFailureSchema),
  pendingRequests: z.number().int().nonnegative(),
  performance: z
    .object({
      firstContentfulPaint: z.number().nonnegative().optional(),
      largestContentfulPaint: z.number().nonnegative().optional(),
      cumulativeLayoutShift: z.number().nonnegative().optional(),
      longTasks: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export type Diagnostics = z.infer<typeof diagnosticsSchema>;
