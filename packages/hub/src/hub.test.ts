import { once } from "node:events";
import { WebSocket } from "ws";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import {
  type EventEnvelope,
  type EventType,
  type JsonObject,
  type Session,
  type Snapshot,
} from "@veya/protocol";
import { startHub } from "./hub.ts";
import { textOf } from "./text.ts";

const sessionTemplate = {
  id: "ses_hub",
  url: "http://127.0.0.1:5173/",
  route: "/",
  mode: "human" as const,
  channel: { status: { runtime: true, cdp: false } },
  viewport: { width: 1440, height: 900, dpr: 1 },
  startedAt: 1,
};

let hub: Awaited<ReturnType<typeof startHub>>;
let wsUrl = "";
let eventSeq = 0;

beforeAll(async () => {
  hub = await startHub({
    port: 0,
    dataDir: ".veya/test-hub",
    contextHistory: 2,
    allowedOrigins: ["http://127.0.0.1:5174"],
  });

  wsUrl = hub.url.replace("http", "ws");
});

afterAll(async () => {
  await hub.close();
});

function envelope(
  sessionId: string,
  traceId: string,
  type: EventType,
  payload: EventEnvelope["payload"] = {},
) {
  eventSeq += 1;

  const event: EventEnvelope = {
    id: `evt_${eventSeq}`,
    seq: eventSeq,
    sessionId,
    traceId,
    spanId: `spn_${eventSeq}`,
    t: 1_000 + eventSeq,
    source: "runtime",
    type,
    payload,
  };

  return event;
}

async function connect(
  id: string,
  url = sessionTemplate.url,
  mode: Session["mode"] = "human",
) {
  const socket = new WebSocket(`${wsUrl}/v1/runtime`);

  await once(socket, "open");

  const welcomed = once(socket, "message");

  socket.send(
    JSON.stringify({
      op: "hello",
      session: { ...sessionTemplate, id, url, mode, startedAt: Date.now() },
    }),
  );

  const [welcome] = await welcomed;

  return { socket, welcome: JSON.parse(textOf(welcome)) };
}

async function commandFor(id: string, body: unknown) {
  const response = await fetch(`${hub.url}/v1/sessions/${id}/commands`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ command: body }),
  });

  return { status: response.status, body: await response.json() };
}

function contextSnapshot(id: string, capturedAt: number, state: JsonObject) {
  const value: Snapshot = {
    protocolVersion: "0.1",
    sessionId: id,
    capturedAt,
    url: "http://127.0.0.1:5173/context",
    route: "/context",
    viewport: sessionTemplate.viewport,
    components: [
      {
        id: "dashboard.revenue",
        type: "RevenueChart",
        name: "RevenueChart",
        status: "mounted",
        visible: true,
        source: { file: "src/App.tsx", line: 38 },
      },
    ],
    state,
    diagnostics: {
      errors: [],
      consoleErrors: 0,
      failedRequests: [],
      slowRequests: [],
      pendingRequests: 0,
    },
    channel: { runtime: true, cdp: false },
  };

  return value;
}

interface FlowState {
  projectCount: number;
  dialogOpen: boolean;
}

function flowSnapshot(id: string, state: FlowState) {
  return contextSnapshot(id, Date.now(), { dashboard: { ...state } });
}

function answerPerform(socket: WebSocket, sessionId: string) {
  const state: FlowState = { projectCount: 0, dialogOpen: false };

  const send = (traceId: string, type: EventType, payload: JsonObject) => {
    socket.send(
      JSON.stringify({
        op: "event",
        event: envelope(sessionId, traceId, type, payload),
      }),
    );
  };

  socket.on("message", (raw) => {
    const message = JSON.parse(textOf(raw));

    if (message.op !== "action.click") {
      return;
    }

    const traceId = `trc_${message.commandId}`;

    if (message.target === "dialog.confirm") {
      state.projectCount += 1;
      state.dialogOpen = false;

      send(traceId, "network.request.completed", { status: 200 });

      send(traceId, "state.changed", {
        path: "dashboard.projectCount",
        previous: state.projectCount - 1,
        current: state.projectCount,
      });
    } else {
      state.dialogOpen = true;

      send(traceId, "interaction.started", {
        kind: "click",
        componentId: message.target,
      });

      send(traceId, "state.changed", {
        path: "dashboard.dialogOpen",
        previous: false,
        current: true,
      });
    }

    socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: flowSnapshot(sessionId, state),
      }),
    );

    socket.send(
      JSON.stringify({
        op: "action.done",
        commandId: message.commandId,
        traceId,
      }),
    );
  });
}

describe("hub", () => {
  it("registers a runtime session and answers health", async () => {
    const { socket, welcome } = await connect("ses_health");

    expect(welcome.op).toBe("welcome");
    expect(welcome.sessionId).toBe("ses_health");

    const health = await fetch(`${hub.url}/v1/health`).then((res) =>
      res.json(),
    );

    const sessions = await fetch(`${hub.url}/v1/sessions`).then((res) =>
      res.json(),
    );

    expect(health.ok).toBe(true);
    expect(health.protocolVersion).toBe("0.1");

    expect(
      sessions.sessions.some(
        (entry: { id: string }) => entry.id === "ses_health",
      ),
    ).toBe(true);

    socket.close();
  });

  it("answers CORS only for the configured renderer origin", async () => {
    const origin = "http://127.0.0.1:5174";

    const allowed = await fetch(`${hub.url}/v1/health`, {
      headers: { origin },
    });

    expect(allowed.headers.get("access-control-allow-origin")).toBe(origin);
    expect(allowed.headers.get("vary")).toBe("origin");

    const foreign = await fetch(`${hub.url}/v1/health`, {
      headers: { origin: "http://127.0.0.1:9999" },
    });

    expect(foreign.headers.get("access-control-allow-origin")).toBeNull();

    const preflight = await fetch(`${hub.url}/v1/sessions`, {
      method: "OPTIONS",
      headers: {
        origin,
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type",
      },
    });

    expect(preflight.status).toBe(204);

    expect(preflight.headers.get("access-control-allow-methods")).toBe(
      "GET,POST,OPTIONS",
    );

    expect(preflight.headers.get("access-control-allow-headers")).toBe(
      "content-type",
    );
  });

  it("stores events and filters them by type and sequence", async () => {
    const { socket } = await connect(
      "ses_events",
      "http://127.0.0.1:5173/events",
    );

    const first = envelope("ses_events", "trc_1", "session.hello");

    socket.send(JSON.stringify({ op: "event", event: first }));

    socket.send(
      JSON.stringify({
        op: "event",
        event: {
          ...envelope("ses_events", "trc_1", "state.changed"),
          seq: first.seq + 1,
        },
      }),
    );

    const all = await fetch(`${hub.url}/v1/sessions/ses_events/events`).then(
      (res) => res.json(),
    );

    const hello = await fetch(
      `${hub.url}/v1/sessions/ses_events/events?type=session.hello`,
    ).then((res) => res.json());

    const since = await fetch(
      `${hub.url}/v1/sessions/ses_events/events?since=${first.seq}`,
    ).then((res) => res.json());

    expect(all.events).toHaveLength(2);
    expect(hello.events).toHaveLength(1);
    expect(since.events).toHaveLength(1);

    socket.close();
  });

  it("runs a perform step list and reports every step", async () => {
    const { socket } = await connect(
      "ses_steps",
      "http://127.0.0.1:5173/steps",
    );

    answerPerform(socket, "ses_steps");

    const { body } = await commandFor("ses_steps", {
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
      timeoutMs: 1_000,
    });

    expect(body.ok).toBe(true);
    expect(body.traceId).toBe("trc_cmd_2");
    expect(body.steps).toHaveLength(4);

    expect(body.steps.map((step: { ok: boolean }) => step.ok)).toEqual([
      true,
      true,
      true,
      true,
    ]);

    expect(body.steps[0].traceId).toBe("trc_cmd_1");
    expect(body.steps[2].traceId).toBe("trc_cmd_2");
    expect(body.observed.length).toBeGreaterThan(0);

    expect(body.stateChanges).toEqual(
      expect.arrayContaining([
        { path: "dashboard.dialogOpen", previous: false, current: true },
        { path: "dashboard.projectCount", previous: 0, current: 1 },
      ]),
    );

    socket.close();
  });

  it("stops a perform step list at the first unmet expectation", async () => {
    const { socket } = await connect(
      "ses_steps_fail",
      "http://127.0.0.1:5173/steps-fail",
    );

    answerPerform(socket, "ses_steps_fail");

    const { body } = await commandFor("ses_steps_fail", {
      kind: "perform",
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        { kind: "click", target: "dialog.confirm" },
        { kind: "expect", expect: { events: ["signal.raised"] } },
        { kind: "click", target: "project.create" },
      ],
      timeoutMs: 100,
    });

    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("expectation_timeout");
    expect(body.error.stepIndex).toBe(3);
    expect(body.error.missing).toEqual(["event:signal.raised"]);
    expect(body.steps).toHaveLength(4);

    expect(body.steps[3]).toMatchObject({
      index: 3,
      kind: "expect",
      ok: false,
    });

    socket.close();
  });

  it("scopes an expectation to the most recent click", async () => {
    const { socket } = await connect(
      "ses_steps_scope",
      "http://127.0.0.1:5173/steps-scope",
    );

    answerPerform(socket, "ses_steps_scope");

    const { body } = await commandFor("ses_steps_scope", {
      kind: "perform",
      steps: [
        { kind: "click", target: "dialog.confirm" },
        { kind: "expect", expect: { events: ["network.request.completed"] } },
        { kind: "click", target: "project.create" },
        { kind: "expect", expect: { events: ["network.request.completed"] } },
      ],
      timeoutMs: 100,
    });

    expect(body.ok).toBe(false);
    expect(body.error.stepIndex).toBe(3);
    expect(body.error.missing).toEqual(["event:network.request.completed"]);

    socket.close();
  });

  it("rejects a malformed perform step list before clicking", async () => {
    const { socket } = await connect(
      "ses_steps_invalid",
      "http://127.0.0.1:5173/steps-invalid",
    );

    answerPerform(socket, "ses_steps_invalid");

    const leading = await commandFor("ses_steps_invalid", {
      kind: "perform",
      steps: [{ kind: "expect", expect: { events: ["state.changed"] } }],
    });

    expect(leading.status).toBe(400);

    const bare = await commandFor("ses_steps_invalid", { kind: "perform" });

    expect(bare.status).toBe(200);
    expect(bare.body.ok).toBe(false);
    expect(bare.body.error.code).toBe("steps_required");

    socket.close();
  });

  it("keeps a click command as one action", async () => {
    const { socket } = await connect(
      "ses_click",
      "http://127.0.0.1:5173/click",
    );

    answerPerform(socket, "ses_click");

    const { body } = await commandFor("ses_click", {
      kind: "click",
      target: "project.create",
    });

    expect(body.ok).toBe(true);
    expect(body.traceId).toBe("trc_cmd_1");
    expect(body.observed).toEqual([]);

    socket.close();
  });

  it("marks the previous session when a newer one arrives for the same url", async () => {
    const first = await connect("ses_old", "http://127.0.0.1:5173/reload");

    const second = await connect("ses_new", "http://127.0.0.1:5173/reload");

    const detail = await fetch(`${hub.url}/v1/sessions/ses_old`).then((res) =>
      res.json(),
    );

    const events = await fetch(
      `${hub.url}/v1/sessions/ses_new/events?type=session.replaced`,
    ).then((res) => res.json());

    expect(detail.replacedBy).toBe("ses_new");
    expect(events.events[0]?.payload.previousSessionId).toBe("ses_old");

    first.socket.close();

    second.socket.close();
  });

  it("keeps a human and an agent session for the same url", async () => {
    const human = await connect(
      "ses_mode_human",
      "http://127.0.0.1:5173/split",
    );

    const agent = await connect(
      "ses_mode_agent",
      "http://127.0.0.1:5173/split",
      "agent",
    );

    const detail = await fetch(`${hub.url}/v1/sessions/ses_mode_human`).then(
      (res) => res.json(),
    );

    const sessions = await fetch(`${hub.url}/v1/sessions`).then((res) =>
      res.json(),
    );

    expect(detail.replacedBy).toBeNull();

    expect(
      sessions.sessions.find(
        (entry: { id: string }) => entry.id === "ses_mode_agent",
      ).mode,
    ).toBe("agent");

    human.socket.close();

    agent.socket.close();
  });

  it("evaluates signals for a session", async () => {
    const { socket } = await connect(
      "ses_signals",
      "http://127.0.0.1:5173/signals",
    );

    const response = await fetch(
      `${hub.url}/v1/sessions/ses_signals/signals`,
    ).then((res) => res.json());

    expect(response.signals).toHaveLength(9);
    expect(response.signals[0]?.rule).toBe("R001");

    socket.close();
  });

  it("answers a visual comparison without a host and validates the request", async () => {
    const { socket } = await connect(
      "ses_visual",
      "http://127.0.0.1:5173/visual",
    );

    const body = {
      reference: "http://127.0.0.1:5173/?reference=1",
      targets: [{ target: "dashboard.revenue" }],
    };

    const compared = await fetch(`${hub.url}/v1/sessions/ses_visual/visual`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    const report = await compared.json();

    expect(compared.status).toBe(200);
    expect(report.ok).toBe(false);
    expect(report.error.code).toBe("host_unavailable");
    expect(report.artifacts).toBeUndefined();

    const invalid = await fetch(`${hub.url}/v1/sessions/ses_visual/visual`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, targets: [] }),
    });

    expect(invalid.status).toBe(400);

    const detail = await fetch(`${hub.url}/v1/sessions/ses_visual`).then(
      (res) => res.json(),
    );

    expect(detail.visual).toBeNull();

    const missing = await fetch(`${hub.url}/v1/sessions/ses_missing/visual`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    expect(missing.status).toBe(404);

    socket.close();
  });

  it("serves a baseline then an incremental context", async () => {
    const { socket } = await connect(
      "ses_context",
      "http://127.0.0.1:5173/context",
    );

    const initial = once(socket, "message");

    socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: contextSnapshot("ses_context", 2_000, {
          dashboard: { projectCount: 0 },
        }),
      }),
    );

    await initial;

    const baselineResponse = await fetch(
      `${hub.url}/v1/sessions/ses_context/context?maxBytes=4096`,
    );

    const baseline = await baselineResponse.json();

    expect(baseline.context.baseline).toBe(true);
    expect(baseline.context.components[0].source.file).toBe("src/App.tsx");
    expect(baseline.context.budget.maxBytes).toBe(4_096);

    const event = envelope("ses_context", "trc_context", "state.changed", {
      path: "dashboard.projectCount",
      previous: 0,
      current: 1,
    });

    const eventAck = once(socket, "message");

    socket.send(JSON.stringify({ op: "event", event }));

    await eventAck;

    const changed = once(socket, "message");

    socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: contextSnapshot("ses_context", 3_000, {
          dashboard: { projectCount: 1 },
        }),
      }),
    );

    await changed;

    const diffResponse = await fetch(
      `${hub.url}/v1/sessions/ses_context/context?since=${baseline.context.cursor}`,
    );

    const diff = await diffResponse.json();

    expect(diff.context.baseline).toBe(false);
    expect(diff.context.since).toBe(baseline.context.cursor);
    expect(diff.context.changes.state[0].path).toBe("dashboard.projectCount");
    expect(diff.context.changes.events[0].seq).toBe(event.seq);

    const unknownResponse = await fetch(
      `${hub.url}/v1/sessions/ses_context/context?since=ctx_missing`,
    );

    const unknown = await unknownResponse.json();

    expect(unknown.context.baseline).toBe(true);
    expect(unknown.context.baselineReason).toBe("cursor_unavailable");

    const smallResponse = await fetch(
      `${hub.url}/v1/sessions/ses_context/context?maxBytes=1024`,
    );

    const small = await smallResponse.json();

    expect(small.context.budget.usedBytes).toBeLessThanOrEqual(1_024);

    expect(
      Buffer.byteLength(JSON.stringify(small.context)),
    ).toBeLessThanOrEqual(1_024);

    const acknowledgements = [4_000, 5_000].map((capturedAt) => {
      const ack = once(socket, "message");

      socket.send(
        JSON.stringify({
          op: "snapshot",
          snapshot: contextSnapshot("ses_context", capturedAt, {
            dashboard: { projectCount: 1 },
          }),
        }),
      );

      return ack;
    });

    await Promise.all(acknowledgements);

    const expiredResponse = await fetch(
      `${hub.url}/v1/sessions/ses_context/context?since=${baseline.context.cursor}`,
    );

    const expired = await expiredResponse.json();

    expect(expired.context.baseline).toBe(true);
    expect(expired.context.baselineReason).toBe("cursor_unavailable");

    const badResponse = await fetch(
      `${hub.url}/v1/sessions/ses_context/context?maxBytes=10`,
    );

    expect(badResponse.status).toBe(400);

    socket.close();
  });

  it("does not accept a cursor from another session", async () => {
    const first = await connect(
      "ses_cursor_a",
      "http://127.0.0.1:5173/cursor-a",
    );

    const firstAck = once(first.socket, "message");

    first.socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: contextSnapshot("ses_cursor_a", 2_000, {}),
      }),
    );

    await firstAck;

    const baseline = await fetch(
      `${hub.url}/v1/sessions/ses_cursor_a/context`,
    ).then((response) => response.json());

    const second = await connect(
      "ses_cursor_b",
      "http://127.0.0.1:5173/cursor-b",
    );

    const secondAck = once(second.socket, "message");

    second.socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: contextSnapshot("ses_cursor_b", 2_000, {}),
      }),
    );

    await secondAck;

    const response = await fetch(
      `${hub.url}/v1/sessions/ses_cursor_b/context?since=${baseline.context.cursor}`,
    ).then((res) => res.json());

    expect(response.context.baseline).toBe(true);
    expect(response.context.baselineReason).toBe("cursor_unavailable");

    first.socket.close();

    second.socket.close();
  });

  it("answers a null context before the first snapshot", async () => {
    const { socket } = await connect(
      "ses_context_empty",
      "http://127.0.0.1:5173/empty",
    );

    const response = await fetch(
      `${hub.url}/v1/sessions/ses_context_empty/context`,
    ).then((res) => res.json());

    expect(response.context).toBeNull();

    socket.close();
  });

  it("answers 404 for a session it never saw", async () => {
    const response = await fetch(`${hub.url}/v1/sessions/ses_missing`);

    expect(response.status).toBe(404);
  });
});

describe("host page sessions", () => {
  const outline = [
    {
      ref: "outline_1",
      tag: "button",
      role: "button",
      name: "Create project",
      selector: "#create",
      bounds: { x: 8, y: 8, width: 80, height: 24 },
      state: { visible: true },
    },
  ];

  const diagnostics = {
    errors: [],
    consoleErrors: 1,
    failedRequests: [
      {
        requestId: "req_page",
        url: "http://127.0.0.1:5173/api",
        method: "GET",
        status: 500,
        durationMs: 12,
      },
    ],
    slowRequests: [],
    pendingRequests: 0,
  };

  it("attaches a page without the runtime and compiles a black-box brief", async () => {
    hub.services.attachPage({
      id: "ses_page",
      mode: "agent",
      url: "http://127.0.0.1:5173/plain",
      viewport: { width: 1440, height: 900, dpr: 1 },
    });

    hub.services.updatePage("ses_page", { outline, diagnostics });

    const sessions = await fetch(`${hub.url}/v1/sessions`).then((res) =>
      res.json(),
    );

    const page = sessions.sessions.find(
      (entry: { id: string }) => entry.id === "ses_page",
    );

    expect(page).toMatchObject({
      origin: "host",
      evidence: "black-box",
      runtime: false,
      cdp: true,
      replacedBy: null,
    });

    const brief = await fetch(`${hub.url}/v1/sessions/ses_page/context`).then(
      (res) => res.json(),
    );

    expect(brief.context.capabilities).toEqual({
      evidence: "black-box",
      runtime: false,
      cdp: true,
      components: false,
      state: false,
      source: false,
      outline: true,
    });

    expect(brief.context.outline).toHaveLength(1);
    expect(brief.context.outline[0].selector).toBe("#create");

    const evaluated = await fetch(`${hub.url}/v1/sessions/ses_page/signals`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    }).then((res) => res.json());

    const skipped = evaluated.signals.filter(
      (signal: { rule: string; status: string; summary: string }) =>
        (signal.rule === "R004" || signal.rule === "R008") &&
        signal.status === "pass" &&
        signal.summary.includes("no Veya runtime"),
    );

    expect(skipped).toHaveLength(2);

    const capabilities = await fetch(`${hub.url}/v1/capabilities`).then((res) =>
      res.json(),
    );

    expect(capabilities.protocol).toBe("0.1");
    expect(capabilities.signals).toHaveLength(9);

    expect(
      capabilities.signals.find(
        (signal: { id: string }) => signal.id === "R004",
      )?.requires,
    ).toBe("runtime");

    const survey = await fetch(`${hub.url}/v1/sessions/ses_page/survey`).then(
      (res) => res.json(),
    );

    expect(survey.survey.counts.controls).toBe(1);
    expect(survey.survey.controls[0].selector).toBe("#create");
    expect(survey.survey.capabilities.evidence).toBe("black-box");
  });

  it("upgrades a host page in place when the runtime greets with its id", async () => {
    const url = "http://127.0.0.1:5173/upgrade";

    hub.services.attachPage({
      id: "ses_upgrade",
      mode: "agent",
      url,
      viewport: { width: 1440, height: 900, dpr: 1 },
    });

    const { socket } = await connect("ses_upgrade", url, "agent");

    const detail = await fetch(`${hub.url}/v1/sessions/ses_upgrade`).then(
      (res) => res.json(),
    );

    expect(detail.session.id).toBe("ses_upgrade");
    expect(detail.session.origin).toBe("host");

    expect(detail.session.channel.status).toEqual({
      runtime: true,
      cdp: true,
    });

    const sessions = await fetch(`${hub.url}/v1/sessions`).then((res) =>
      res.json(),
    );

    const rows = sessions.sessions.filter(
      (entry: { id: string }) => entry.id === "ses_upgrade",
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.evidence).toBe("white-box");

    socket.close();
  });
});
