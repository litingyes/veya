import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { type EventEnvelope, type Signal, type Snapshot } from "@veya/protocol";
import {
  hubJson,
  startApp,
  startDemo,
  stop,
  type Ready,
} from "./app.test-utils.ts";

interface SessionRow {
  id: string;
  url: string;
  mode: string;
  runtime: boolean;
  replacedBy: string | null;
}

interface VisualReportRow {
  ok: boolean;
  reference: string;
  viewport: { width: number; height: number };
  targets: Array<{
    target: string;
    status: string;
    componentId?: string;
    source?: { file: string } | null;
    differences: Array<{
      kind: string;
      property: string;
      expected: unknown;
      actual: unknown;
    }>;
  }>;
  tokens: {
    changed: Array<{ name: string; expected: string; actual: string }>;
    missing: string[];
    extra: string[];
    truncated: boolean;
  };
  mismatches: number;
  artifacts?: { live: string; reference: string };
  error?: { code: string; message: string };
}

interface ScenarioReportRow {
  ok: boolean;
  name: string;
  sessionId: string;
  steps: Array<{
    index: number;
    kind: string;
    ok: boolean;
    traceId?: string;
    artifactId?: string;
    label?: string;
    missing?: string[];
    error?: { code: string; message: string };
  }>;
  error?: {
    code: string;
    message: string;
    stepIndex?: number;
    missing?: string[];
  };
}

let demo: Awaited<ReturnType<typeof startDemo>>;
let app: Awaited<ReturnType<typeof startApp>>;
let ready: Ready;
let sessionId = "";
let humanSessionId = "";
let agentSessionId = "";

beforeAll(async () => {
  demo = await startDemo(5173);

  await demo.ready;

  app = await startApp("http://127.0.0.1:5173/", 7317);

  ready = await app.ready;

  const sessions = await hubJson(ready.hub, "/v1/sessions");

  const rows: SessionRow[] = JSON.parse(
    JSON.stringify(sessions.sessions ?? []),
  );

  const live = rows.filter(
    (session) => session.runtime && session.replacedBy === null,
  );

  humanSessionId = live.find((session) => session.mode === "human")?.id ?? "";

  agentSessionId = live.find((session) => session.mode === "agent")?.id ?? "";

  sessionId = humanSessionId;
});

afterAll(() => {
  stop(app?.process);

  stop(demo?.process);
});

async function snapshotFor(id: string) {
  const payload = await hubJson(ready.hub, `/v1/sessions/${id}`);

  const text = JSON.stringify(payload.snapshot ?? null);
  const snap: Snapshot | null = JSON.parse(text);

  return snap;
}

async function snapshot() {
  return snapshotFor(sessionId);
}

async function commandFor(id: string, body: unknown) {
  return hubJson(ready.hub, `/v1/sessions/${id}/commands`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ command: body }),
  });
}

async function command(body: unknown) {
  return commandFor(sessionId, body);
}

async function visualFor(id: string, request: unknown) {
  const payload = await hubJson(ready.hub, `/v1/sessions/${id}/visual`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });

  const report: VisualReportRow = JSON.parse(JSON.stringify(payload));

  return report;
}

async function scenarioFor(id: string, document: unknown) {
  const payload = await hubJson(ready.hub, `/v1/sessions/${id}/scenario`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(document),
  });

  const report: ScenarioReportRow = JSON.parse(JSON.stringify(payload));

  return report;
}

describe("veya acceptance", () => {
  it("registers an instrumented session with source-mapped components", async () => {
    const health = await hubJson(ready.hub, "/v1/health");

    const snap = await snapshot();

    expect(health.ok).toBe(true);
    expect(ready.mcp).toBe(`${ready.hub}/mcp`);
    expect(sessionId).not.toBe("");
    expect(humanSessionId).not.toBe("");
    expect(agentSessionId).not.toBe("");
    expect(agentSessionId).not.toBe(humanSessionId);
    expect(snap?.channel.runtime).toBe(true);

    const revenue = snap?.components.find(
      (component) => component.id === "dashboard.revenue",
    );

    expect(revenue?.source?.file).toBe("src/App.tsx");
    expect(snap?.diagnostics.failedRequests.length).toBeGreaterThan(0);
  });

  it("records a causal chain when a project is created", async () => {
    const created = await command({
      kind: "perform",
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        { kind: "click", target: "dialog.confirm" },
        {
          kind: "expect",
          expect: {
            events: ["network.request.completed", "state.changed"],
            state: { "dashboard.projectCount": 1 },
          },
        },
      ],
      timeoutMs: 5_000,
    });

    expect(created.ok).toBe(true);
    expect(created.traceId).toBeTruthy();
    expect(created.steps).toHaveLength(4);
    expect(created.steps.every((step: { ok: boolean }) => step.ok)).toBe(true);

    expect(
      created.stateChanges.map((change: { path: string }) => change.path),
    ).toContain("dashboard.projectCount");

    const chain = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/traces/${created.traceId}`,
    );

    const spans: EventEnvelope[] = JSON.parse(
      JSON.stringify(chain.spans ?? []),
    );

    const types = spans.map((span) => span.type);

    expect(types).toContain("interaction.started");
    expect(types).toContain("network.request.completed");
    expect(types).toContain("state.changed");
  });

  it("refuses an expectation the product never satisfies", async () => {
    const refused = await command({
      kind: "perform",
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        { kind: "click", target: "dialog.confirm" },
        { kind: "expect", expect: { events: ["signal.raised"] } },
      ],
      timeoutMs: 800,
    });

    expect(refused.ok).toBe(false);
    expect(refused.error.code).toBe("expectation_timeout");
    expect(refused.error.stepIndex).toBe(3);
    expect(refused.error.missing).toEqual(["event:signal.raised"]);
    expect(refused.steps).toHaveLength(4);
  });

  it("finds the planted defects with evidence", async () => {
    const evaluated = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/signals`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ viewport: { width: 390, height: 844 } }),
      },
    );

    const signals: Signal[] = JSON.parse(JSON.stringify(evaluated.signals));
    const failing = signals.filter((signal) => signal.status === "fail");
    const rules = new Set(failing.map((signal) => signal.rule));

    expect(rules.has("R002")).toBe(true);
    expect(rules.has("R003")).toBe(true);
    expect(rules.has("R004")).toBe(true);
    expect(rules.has("R005")).toBe(true);
    expect(rules.has("R006")).toBe(true);

    const stuck = failing.find((signal) => signal.rule === "R004");

    expect(stuck?.evidence.componentId).toBe("dashboard.revenue");
    expect(stuck?.evidence.source?.file).toBe("src/App.tsx");

    const overflow = failing.find((signal) => signal.rule === "R005");

    expect(overflow?.summary).toContain("390px");
    expect(overflow?.evidence.artifactId).toBeTruthy();
  });

  it("compiles a budgeted context baseline and a diff", async () => {
    const baselineResponse = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/context?maxBytes=8192`,
    );

    const baseline = baselineResponse.context;

    expect(baseline.baseline).toBe(true);
    expect(baseline.cursor).toBeTruthy();
    expect(baseline.budget.maxBytes).toBe(8_192);
    expect(baseline.budget.usedBytes).toBeLessThanOrEqual(8_192);

    expect(baseline.budget.usedBytes).toBe(
      Buffer.byteLength(JSON.stringify(baseline)),
    );

    const revenue = baseline.components.find(
      (component: { id: string }) => component.id === "dashboard.revenue",
    );

    expect(revenue?.source?.file).toBe("src/App.tsx");

    const smallResponse = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/context?maxBytes=1024`,
    );

    const small = smallResponse.context;

    expect(small.budget.maxBytes).toBe(1_024);
    expect(Buffer.byteLength(JSON.stringify(small))).toBeLessThanOrEqual(1_024);

    const opened = await command({
      kind: "perform",
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
      ],
      timeoutMs: 5_000,
    });

    expect(opened.ok).toBe(true);

    const beforeResponse = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/context?maxBytes=8192`,
    );

    const before = beforeResponse.context;

    expect(before.state.dashboard.dialogOpen).toBe(true);

    const closed = await command({
      kind: "perform",
      steps: [
        { kind: "click", target: "dialog.cancel" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": false } },
        },
      ],
      timeoutMs: 5_000,
    });

    expect(closed.ok).toBe(true);

    const diffResponse = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/context?since=${before.cursor}`,
    );

    const diff = diffResponse.context;

    expect(diff.baseline).toBe(false);
    expect(diff.cursor).not.toBe(before.cursor);
    expect(Buffer.byteLength(JSON.stringify(diff))).toBeLessThanOrEqual(8_192);

    const change = diff.changes.state.find(
      (entry: { path: string }) => entry.path === "dashboard.dialogOpen",
    );

    expect(change?.current).toBe(false);

    const expiredResponse = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/context?since=ctx_missing`,
    );

    expect(expiredResponse.context).toMatchObject({
      baseline: true,
      baselineReason: "cursor_unavailable",
    });
  });

  it("routes commands to the window that owns the session", async () => {
    const humanBefore = await snapshotFor(humanSessionId);

    const resized = await commandFor(agentSessionId, {
      kind: "resize",
      value: "500x500",
    });

    expect(resized.ok).toBe(true);

    const opened = await commandFor(agentSessionId, {
      kind: "perform",
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
      ],
      timeoutMs: 5_000,
    });

    expect(opened.ok).toBe(true);

    const agentAfter = await snapshotFor(agentSessionId);

    const humanAfter = await snapshotFor(humanSessionId);

    expect(agentAfter?.viewport.width).toBeGreaterThan(400);
    expect(agentAfter?.viewport.width).toBeLessThan(600);
    expect(humanAfter?.viewport.width).toBe(humanBefore?.viewport.width);
    expect(humanAfter?.url).toBe(humanBefore?.url);
  });

  it("compares the page with a reference page and exposes the differences", async () => {
    const request = {
      reference: "http://127.0.0.1:5173/?reference=1",
      viewport: { width: 1_440, height: 900 },
      targets: [{ target: '[data-veya-id="dashboard.revenue"] .muted' }],
      waitFor: "#root",
    };

    const report = await visualFor(agentSessionId, request);

    expect(report.error).toBeUndefined();
    expect(report.ok).toBe(false);
    expect(report.mismatches).toBeGreaterThanOrEqual(2);

    const target = report.targets[0];

    expect(target?.status).toBe("difference");
    expect(target?.componentId).toBe("dashboard.revenue");
    expect(target?.source?.file).toBe("src/features/revenue/RevenueChart.tsx");

    const color = target?.differences.find(
      (difference) => difference.property === "color",
    );

    expect(color?.expected).toBe("rgb(107, 114, 128)");
    expect(color?.actual).toBe("rgb(156, 163, 175)");

    const token = report.tokens.changed.find(
      (entry) => entry.name === "--color-muted",
    );

    expect(token?.name).toBe("--color-muted");
    expect(token?.expected).not.toBe(token?.actual);

    expect(report.artifacts?.live).toBeTruthy();
    expect(report.artifacts?.reference).toBeTruthy();

    const artifactIds = [
      report.artifacts?.live,
      report.artifacts?.reference,
    ].filter((id): id is string => typeof id === "string");

    expect(artifactIds).toHaveLength(2);

    const artifacts = await Promise.all(
      artifactIds.map(async (id) => {
        const artifact = await fetch(`${ready.hub}/v1/artifacts/${id}`);

        return {
          status: artifact.status,
          type: artifact.headers.get("content-type"),
          bytes: (await artifact.arrayBuffer()).byteLength,
        };
      }),
    );

    for (const artifact of artifacts) {
      expect(artifact.status).toBe(200);
      expect(artifact.type).toBe("image/png");
      expect(artifact.bytes).toBeGreaterThan(0);
    }

    const detail = await hubJson(ready.hub, `/v1/sessions/${agentSessionId}`);

    expect(detail.visual?.reference).toBe(request.reference);

    const evaluated = await hubJson(
      ready.hub,
      `/v1/sessions/${agentSessionId}/signals`,
    );

    const signals: Array<{
      rule: string;
      status: string;
      summary: string;
      evidence: { source?: { file?: string } | null; artifactId?: string };
    }> = JSON.parse(JSON.stringify(evaluated.signals));

    const finding = signals.find(
      (signal) => signal.rule === "R009" && signal.status === "fail",
    );

    expect(finding?.summary).toContain("color");

    expect(finding?.evidence.source?.file).toBe(
      "src/features/revenue/RevenueChart.tsx",
    );

    expect(finding?.evidence.artifactId).toBe(report.artifacts?.live);

    const brief = await hubJson(
      ready.hub,
      `/v1/sessions/${agentSessionId}/context`,
    );

    expect(
      brief.context.signals.some(
        (signal: { rule: string }) => signal.rule === "R009",
      ),
    ).toBe(true);

    const sessions = await hubJson(ready.hub, "/v1/sessions");

    const rows: SessionRow[] = JSON.parse(JSON.stringify(sessions.sessions));
    const live = rows.filter((session) => session.replacedBy === null);

    expect(live).toHaveLength(2);

    expect(live.some((session) => session.url.includes("reference=1"))).toBe(
      false,
    );

    const matched = await visualFor(agentSessionId, {
      ...request,
      reference: "http://127.0.0.1:5173/",
    });

    expect(matched.error).toBeUndefined();
    expect(matched.ok).toBe(true);
    expect(matched.mismatches).toBe(0);
    expect(matched.targets[0]?.status).toBe("match");
  });

  it("runs a verified scenario and stops at the first failure", async () => {
    const report = await scenarioFor(agentSessionId, {
      name: "create a project",
      timeoutMs: 5_000,
      steps: [
        { kind: "navigate", url: "http://127.0.0.1:5173/" },
        { kind: "resize", width: 1_280, height: 800 },
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        { kind: "screenshot", label: "dialog-open" },
        { kind: "click", target: "dialog.cancel" },
        {
          kind: "expect",
          expect: {
            events: ["state.changed"],
            state: { "dashboard.dialogOpen": false },
          },
        },
      ],
    });

    expect(report.ok).toBe(true);
    expect(report.name).toBe("create a project");
    expect(report.sessionId).toBe(agentSessionId);

    expect(report.steps.map((step) => step.kind)).toEqual([
      "navigate",
      "resize",
      "click",
      "expect",
      "screenshot",
      "click",
      "expect",
    ]);

    expect(report.steps.every((step) => step.ok)).toBe(true);
    expect(report.steps[2]?.traceId).toBeTruthy();

    const screenshot = report.steps.find((step) => step.kind === "screenshot");

    expect(screenshot?.label).toBe("dialog-open");
    expect(screenshot?.artifactId).toBeTruthy();

    const artifact = await fetch(
      `${ready.hub}/v1/artifacts/${screenshot?.artifactId}`,
    );

    expect(artifact.status).toBe(200);
    expect(artifact.headers.get("content-type")).toBe("image/png");

    expect((await artifact.arrayBuffer()).byteLength).toBeGreaterThan(0);

    const failed = await scenarioFor(agentSessionId, {
      name: "wrong count",
      timeoutMs: 1_000,
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        {
          kind: "expect",
          expect: { state: { "dashboard.projectCount": 99 } },
        },
        { kind: "click", target: "dialog.cancel" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": false } },
        },
      ],
    });

    expect(failed.ok).toBe(false);
    expect(failed.steps).toHaveLength(3);
    expect(failed.steps[2]?.ok).toBe(false);
    expect(failed.steps[2]?.missing).toEqual(["state:dashboard.projectCount"]);

    expect(failed.error).toMatchObject({
      code: "expectation_timeout",
      stepIndex: 2,
      missing: ["state:dashboard.projectCount"],
    });

    const recovered = await scenarioFor(agentSessionId, {
      name: "close the dialog",
      timeoutMs: 2_000,
      steps: [
        { kind: "click", target: "dialog.cancel" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": false } },
        },
      ],
    });

    expect(recovered.ok).toBe(true);
    expect(recovered.steps).toHaveLength(2);
  });
});
