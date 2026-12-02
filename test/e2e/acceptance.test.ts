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
  mode: string;
  runtime: boolean;
  replacedBy: string | null;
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
});
