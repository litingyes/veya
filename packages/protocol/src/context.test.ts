import { describe, expect, it } from "vite-plus/test";
import { CONTEXT_BUDGET } from "./context-budget.ts";
import { contextDocumentSchema, type ContextDocument } from "./context.ts";

const signal = {
  id: "R004-fail-0",
  rule: "R004" as const,
  severity: "high" as const,
  status: "fail" as const,
  title: "Stuck loading",
  summary: "RevenueChart stayed in a loading state after a request failed",
  fixHint:
    "Give the request an error branch so the component leaves its loading state.",
  detectedAt: 1_000,
  evidence: {
    componentId: "dashboard.revenue",
    source: { file: "src/App.tsx", line: 38 },
    requestId: "req_1",
  },
};

const page = {
  capturedAt: 1_000,
  url: "http://127.0.0.1:5173/",
  route: "/",
  title: "Workspace",
  mode: "human" as const,
  viewport: { width: 1_440, height: 900, dpr: 2 },
  channel: { runtime: true, cdp: true },
};

const base: ContextDocument = {
  protocolVersion: "0.1",
  sessionId: "ses_context",
  cursor: "ctx_1",
  generatedAt: 2_000,
  baseline: true,
  budget: { maxBytes: 8_192, usedBytes: 640, truncated: false },
  page,
  capabilities: {
    evidence: "white-box",
    runtime: true,
    cdp: true,
    components: true,
    state: true,
    source: true,
    outline: false,
  },
  signals: [signal],
  outline: [],
  components: [
    {
      id: "dashboard.revenue",
      type: "RevenueChart",
      name: "RevenueChart",
      purpose: "Show the revenue trend for the current quarter",
      role: "content",
      status: "mounted",
      visible: true,
      loading: true,
      dataStatus: "loading",
      source: { file: "src/App.tsx", line: 38 },
    },
  ],
  state: { dashboard: { projectCount: 0 } },
  diagnostics: {
    errors: [],
    consoleErrors: 0,
    failedRequests: [],
    slowRequests: [],
    pendingRequests: 0,
  },
  events: [
    {
      seq: 1,
      t: 1_000,
      type: "state.changed",
      traceId: "trc_1",
      summary: "dashboard.projectCount: null → 0",
    },
  ],
  omitted: {
    outline: 0,
    components: 0,
    state: 0,
    events: 0,
    signals: 0,
    diagnostics: 0,
  },
  next: [],
};

const diff: ContextDocument = {
  protocolVersion: "0.1",
  sessionId: "ses_context",
  cursor: "ctx_2",
  generatedAt: 3_000,
  baseline: false,
  since: "ctx_1",
  budget: { maxBytes: 8_192, usedBytes: 320, truncated: false },
  page,
  capabilities: {
    evidence: "white-box",
    runtime: true,
    cdp: true,
    components: true,
    state: true,
    source: true,
    outline: false,
  },
  signals: [],
  changes: {
    components: {
      added: [],
      removed: ["dashboard.old"],
      changed: [],
    },
    state: [
      {
        path: "dashboard.projectCount",
        previous: 0,
        current: 1,
      },
    ],
    events: [
      {
        seq: 2,
        t: 2_000,
        type: "state.changed",
        traceId: "trc_2",
        summary: "dashboard.projectCount: 0 → 1",
      },
    ],
  },
  omitted: {
    outline: 0,
    components: 0,
    state: 0,
    events: 0,
    signals: 0,
    diagnostics: 0,
  },
  next: [],
};

describe("context document", () => {
  it("parses a baseline and a diff", () => {
    expect(contextDocumentSchema.parse(base).baseline).toBe(true);
    expect(contextDocumentSchema.parse(diff).baseline).toBe(false);
  });

  it("keeps a null source as a fact", () => {
    const parsed = contextDocumentSchema.parse({
      ...base,
      components: [{ ...base.components[0], source: null }],
    });

    expect(parsed).toMatchObject({
      baseline: true,
      components: [{ id: "dashboard.revenue", source: null }],
    });
  });

  it("carries CJK text through the schema", () => {
    const parsed = contextDocumentSchema.parse({
      ...base,
      page: { ...page, title: "工作台", route: "/项目" },
      state: { dashboard: { label: "收入趋势" } },
    });

    expect(JSON.stringify(parsed)).toContain("工作台");
    expect(JSON.stringify(parsed)).toContain("收入趋势");
  });

  it("strips fields that are not part of the contract", () => {
    const parsed = contextDocumentSchema.parse({
      ...base,
      extra: true,
    });

    expect("extra" in parsed).toBe(false);
  });

  it("rejects a diff without a since cursor", () => {
    const { since, ...withoutSince } = diff;
    const result = contextDocumentSchema.safeParse(withoutSince);

    expect(since).toBe("ctx_1");
    expect(result.success).toBe(false);
  });

  it("exposes the default, minimum and maximum budget", () => {
    expect(CONTEXT_BUDGET.default).toBe(8_192);
    expect(CONTEXT_BUDGET.min).toBe(1_024);
    expect(CONTEXT_BUDGET.max).toBe(65_536);
  });
});
