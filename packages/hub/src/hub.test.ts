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

function answerClicks(
  socket: WebSocket,
  sessionId: string,
  snapshot: Snapshot,
) {
  socket.on("message", (raw) => {
    const message = JSON.parse(textOf(raw));

    if (message.op !== "action.click") {
      return;
    }

    const traceId = `trc_${message.commandId}`;

    socket.send(
      JSON.stringify({
        op: "event",
        event: envelope(sessionId, traceId, "interaction.started", {
          target: message.target,
        }),
      }),
    );

    socket.send(
      JSON.stringify({
        op: "event",
        event: envelope(sessionId, traceId, "state.changed", {
          path: "dashboard.projectCount",
          current: 1,
        }),
      }),
    );

    socket.send(JSON.stringify({ op: "snapshot", snapshot }));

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

  it("resolves a perform command only when the expectation holds", async () => {
    const { socket } = await connect(
      "ses_perform",
      "http://127.0.0.1:5173/perform",
    );

    const snapshot: Snapshot = {
      protocolVersion: "0.1",
      sessionId: "ses_perform",
      capturedAt: 2_000,
      url: sessionTemplate.url,
      route: "/",
      viewport: sessionTemplate.viewport,
      components: [],
      state: { dashboard: { projectCount: 1 } },
      diagnostics: {
        errors: [],
        consoleErrors: 0,
        failedRequests: [],
        slowRequests: [],
        pendingRequests: 0,
      },
      channel: { runtime: true, cdp: false },
    };

    answerClicks(socket, "ses_perform", snapshot);

    const success = await fetch(`${hub.url}/v1/sessions/ses_perform/commands`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        command: {
          kind: "perform",
          target: "project.create",
          expect: {
            events: ["state.changed"],
            state: { "dashboard.projectCount": 1 },
          },
          timeoutMs: 1_000,
        },
      }),
    }).then((res) => res.json());

    expect(success.ok).toBe(true);
    expect(success.traceId).toBe("trc_cmd_1");
    expect(success.observed.length).toBeGreaterThan(0);

    const failure = await fetch(`${hub.url}/v1/sessions/ses_perform/commands`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        command: {
          kind: "perform",
          target: "project.create",
          expect: { events: ["network.request.completed"] },
          timeoutMs: 100,
        },
      }),
    }).then((res) => res.json());

    expect(failure.ok).toBe(false);
    expect(failure.error.code).toBe("expectation_timeout");
    expect(failure.error.missing).toEqual(["event:network.request.completed"]);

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

    expect(response.signals).toHaveLength(8);
    expect(response.signals[0]?.rule).toBe("R001");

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
