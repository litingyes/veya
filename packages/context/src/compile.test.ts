import { describe, expect, it } from "vite-plus/test";
import { contextDocumentSchema, type ContextDocument } from "@veya/protocol";
import { compileContext } from "./compile.ts";
import {
  makeEvent,
  makeInput,
  makeSignal,
  makeSnapshot,
} from "./fixtures.test-utils.ts";

function asBaseline(document: ContextDocument) {
  if (!document.baseline) {
    throw new Error("Expected a baseline document");
  }

  return document;
}

function asDiff(document: ContextDocument) {
  if (document.baseline) {
    throw new Error("Expected a diff document");
  }

  return document;
}

const snapshot = makeSnapshot({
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
      bounds: { x: 0, y: 0, width: 640, height: 320 },
      props: { secret: true },
    },
    {
      id: "dashboard.projects",
      type: "ProjectList",
      role: "content",
      status: "mounted",
      visible: true,
      dataStatus: "ready",
      source: { file: "src/features/projects/ProjectList.tsx", line: 5 },
    },
  ],
  state: { dashboard: { projectCount: 0, dialogOpen: false } },
  diagnostics: {
    errors: [],
    consoleErrors: 1,
    failedRequests: [
      {
        requestId: "req_1",
        url: "/api/revenue",
        method: "GET",
        status: 500,
        durationMs: 12,
      },
    ],
    slowRequests: [],
    pendingRequests: 1,
  },
});

const events = [
  makeEvent({
    seq: 0,
    type: "state.changed",
    payload: {
      path: "dashboard.projectCount",
      previous: null,
      current: 0,
    },
  }),
  makeEvent({
    id: "evt_1",
    seq: 1,
    type: "network.request.failed",
    payload: {
      requestId: "req_1",
      method: "GET",
      url: "/api/revenue",
      status: 500,
      durationMs: 12,
    },
  }),
];

const signals = [
  makeSignal(),
  makeSignal({
    id: "R003-pass-0",
    rule: "R003",
    status: "pass",
    title: "Failed request",
    summary: "Every request completed without a failing status.",
    evidence: {},
  }),
];

describe("compileContext baseline", () => {
  it("projects a small, source-linked brief", () => {
    const document = asBaseline(
      compileContext(makeInput({ snapshot, events, signals })),
    );

    expect(document.baseline).toBe(true);
    expect(document.cursor).toBe("ctx_1");
    expect(document.page.route).toBe("/");
    expect(document.signals).toHaveLength(1);
    expect(document.signals[0]?.rule).toBe("R004");
    expect(document.components).toHaveLength(2);

    expect(document.components[0]?.source).toEqual({
      file: "src/App.tsx",
      line: 38,
    });

    expect(document.components[0]).not.toHaveProperty("bounds");
    expect(document.components[0]).not.toHaveProperty("props");

    expect(document.state).toEqual({
      dashboard: { projectCount: 0, dialogOpen: false },
    });

    expect(document.diagnostics.failedRequests).toHaveLength(1);
    expect(document.events).toHaveLength(2);
    expect(document.events[1]?.summary).toContain("500");

    expect(document.omitted).toEqual({
      outline: 0,
      components: 0,
      state: 0,
      events: 0,
      signals: 0,
      diagnostics: 0,
    });

    expect(document.next).toEqual([]);

    expect(document.budget.usedBytes).toBe(
      Buffer.byteLength(JSON.stringify(document)),
    );

    expect(contextDocumentSchema.safeParse(document).success).toBe(true);
  });

  it("falls back to a baseline for an unknown cursor", () => {
    const document = compileContext(
      makeInput({ since: "ctx_missing", base: null }),
    );

    expect(document).toMatchObject({
      baseline: true,
      baselineReason: "cursor_unavailable",
    });
  });

  it("is deterministic for the same evidence", () => {
    const input = makeInput({ snapshot, events, signals });

    expect(JSON.stringify(compileContext(input))).toBe(
      JSON.stringify(compileContext(input)),
    );
  });
});

describe("compileContext diff", () => {
  const base = makeSnapshot({
    components: [
      {
        id: "dashboard.revenue",
        type: "RevenueChart",
        status: "mounted",
        visible: true,
        loading: true,
        dataStatus: "loading",
        source: { file: "src/App.tsx", line: 38 },
      },
      {
        id: "dashboard.projects",
        type: "ProjectList",
        status: "mounted",
        visible: true,
        source: { file: "src/App.tsx", line: 55 },
      },
    ],
    state: { dashboard: { projectCount: 0, dialogOpen: false } },
  });

  const current = makeSnapshot({
    capturedAt: 3_000,
    components: [
      {
        id: "dashboard.revenue",
        type: "RevenueChart",
        status: "mounted",
        visible: true,
        dataStatus: "ready",
        source: { file: "src/App.tsx", line: 38 },
      },
      {
        id: "dashboard.activity",
        type: "ActivityFeed",
        status: "mounted",
        visible: true,
        source: { file: "src/App.tsx", line: 70 },
      },
    ],
    state: { dashboard: { projectCount: 1, dialogOpen: true } },
  });

  const changedEvents = [
    makeEvent({ seq: 0 }),
    makeEvent({
      id: "evt_1",
      seq: 1,
      payload: {
        path: "dashboard.dialogOpen",
        previous: false,
        current: true,
      },
    }),
    makeEvent({
      id: "evt_2",
      seq: 2,
      type: "network.request.completed",
      payload: {
        method: "POST",
        url: "/api/projects",
        status: 201,
        durationMs: 30,
      },
    }),
  ];

  it("reports only what moved since the base snapshot", () => {
    const document = asDiff(
      compileContext(
        makeInput({
          snapshot: current,
          events: changedEvents,
          since: "ctx_1",
          cursor: "ctx_2",
          base: { seq: 0, snapshot: base },
        }),
      ),
    );

    expect(document.baseline).toBe(false);
    expect(document.since).toBe("ctx_1");
    expect(document.cursor).toBe("ctx_2");

    expect(document.changes.components.added.map((entry) => entry.id)).toEqual([
      "dashboard.activity",
    ]);

    expect(document.changes.components.removed).toEqual(["dashboard.projects"]);

    expect(
      document.changes.components.changed.map((entry) => entry.id),
    ).toEqual(["dashboard.revenue"]);

    expect(document.changes.state.map((change) => change.path)).toEqual([
      "dashboard.dialogOpen",
      "dashboard.projectCount",
    ]);

    expect(document.changes.events.map((event) => event.seq)).toEqual([1, 2]);

    expect(document.omitted).toEqual({
      outline: 0,
      components: 0,
      state: 0,
      events: 0,
      signals: 0,
      diagnostics: 0,
    });

    expect(contextDocumentSchema.safeParse(document).success).toBe(true);
  });

  it("returns an empty diff when nothing moved", () => {
    const document = asDiff(
      compileContext(
        makeInput({
          snapshot: current,
          events: [],
          since: "ctx_1",
          cursor: "ctx_2",
          base: { seq: 0, snapshot: current },
        }),
      ),
    );

    expect(document.baseline).toBe(false);

    expect(document.changes.components).toEqual({
      added: [],
      removed: [],
      changed: [],
    });

    expect(document.changes.state).toEqual([]);
    expect(document.changes.events).toEqual([]);
    expect(document.budget.truncated).toBe(false);
  });
});
