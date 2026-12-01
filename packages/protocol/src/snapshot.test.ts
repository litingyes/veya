import { describe, expect, it } from "vite-plus/test";
import { snapshotSchema } from "./snapshot.ts";

const snapshot = {
  protocolVersion: "0.1",
  sessionId: "ses_1",
  capturedAt: 1_795_760_000_000,
  url: "http://127.0.0.1:5173/dashboard",
  route: "/dashboard",
  viewport: { width: 1440, height: 900, dpr: 2 },
  state: { "dashboard.revenue": { status: "loading" } },
  diagnostics: {
    errors: [],
    consoleErrors: 0,
    failedRequests: [],
    slowRequests: [],
    pendingRequests: 1,
  },
  channel: { runtime: true, cdp: true },
  components: [
    {
      id: "dashboard.revenue",
      type: "RevenueChart",
      purpose: "Show revenue trend",
      role: "content" as const,
      status: "mounted" as const,
      visible: true,
      loading: true,
      dataStatus: "loading" as const,
      source: { file: "src/features/revenue/RevenueChart.tsx", line: 42 },
      children: [
        {
          id: "dashboard.revenue.spinner",
          type: "Spinner",
          status: "mounted" as const,
          visible: true,
          source: null,
        },
      ],
    },
  ],
};

describe("snapshot", () => {
  it("keeps the component tree and null sources", () => {
    const parsed = snapshotSchema.parse(snapshot);
    const root = parsed.components[0];

    expect(root?.children?.[0]?.source).toBeNull();
    expect(root?.source?.file).toBe("src/features/revenue/RevenueChart.tsx");
  });

  it("rejects a viewport without a size", () => {
    const result = snapshotSchema.safeParse({
      ...snapshot,
      viewport: { width: 0, height: 900, dpr: 1 },
    });

    expect(result.success).toBe(false);
  });
});
