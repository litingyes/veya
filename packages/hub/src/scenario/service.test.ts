import { once } from "node:events";
import { WebSocket } from "ws";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test";
import { type EventType, type JsonObject } from "@veya/protocol";
import { startHub } from "../hub.ts";
import { textOf } from "../text.ts";

interface ReportRow {
  ok: boolean;
  sessionId: string;
  steps: Array<{
    index: number;
    kind: string;
    ok: boolean;
    traceId?: string;
    missing?: string[];
    artifactId?: string;
    error?: { code: string; message: string };
  }>;
  error?: {
    code: string;
    message: string;
    stepIndex?: number;
    missing?: string[];
  };
}

const sessionId = "ses_scenario";

let hub: Awaited<ReturnType<typeof startHub>>;
let socket: WebSocket;
let eventSeq = 0;
let state = { projectCount: 0, dialogOpen: false };
let clicks: string[] = [];

function snapshot() {
  return {
    protocolVersion: "0.1",
    sessionId,
    capturedAt: 1_000 + eventSeq,
    url: "http://127.0.0.1:5173/",
    route: "/",
    viewport: { width: 1_440, height: 900, dpr: 1 },
    components: [],
    state: { dashboard: { ...state } },
    diagnostics: {
      errors: [],
      consoleErrors: 0,
      failedRequests: [],
      slowRequests: [],
      pendingRequests: 0,
    },
    channel: { runtime: true, cdp: false },
  };
}

function envelope(traceId: string, type: EventType, payload: JsonObject = {}) {
  eventSeq += 1;

  return {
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
}

function send(traceId: string, type: EventType, payload: JsonObject = {}) {
  socket.send(
    JSON.stringify({ op: "event", event: envelope(traceId, type, payload) }),
  );
}

async function scenarioFor(id: string, body: unknown) {
  const response = await fetch(`${hub.url}/v1/sessions/${id}/scenario`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  const report: ReportRow = JSON.parse(await response.text());

  return { status: response.status, body: report };
}

beforeAll(async () => {
  hub = await startHub({ port: 0, dataDir: ".veya/scenario-test" });

  socket = new WebSocket(`${hub.url.replace("http", "ws")}/v1/runtime`);

  await once(socket, "open");

  const welcomed = once(socket, "message");

  socket.send(
    JSON.stringify({
      op: "hello",
      session: {
        id: sessionId,
        url: "http://127.0.0.1:5173/",
        route: "/",
        mode: "human",
        channel: { status: { runtime: true, cdp: false } },
        viewport: { width: 1_440, height: 900, dpr: 1 },
        startedAt: 1,
      },
    }),
  );

  await welcomed;

  const acknowledged = once(socket, "message");

  socket.send(JSON.stringify({ op: "snapshot", snapshot: snapshot() }));

  await acknowledged;

  socket.on("message", (raw) => {
    const message: Record<string, unknown> = JSON.parse(textOf(raw));

    if (message.op !== "action.click") {
      return;
    }

    const target = String(message.target);
    const commandId = String(message.commandId);
    const traceId = `trc_${commandId}`;

    clicks.push(target);

    if (target === "dialog.confirm") {
      state = {
        ...state,
        projectCount: state.projectCount + 1,
        dialogOpen: false,
      };

      send(traceId, "network.request.completed", { status: 200 });

      send(traceId, "state.changed", {
        path: "dashboard.projectCount",
        previous: state.projectCount - 1,
        current: state.projectCount,
      });
    } else {
      state = { ...state, dialogOpen: true };

      send(traceId, "interaction.started", {
        kind: "click",
        componentId: target,
      });

      send(traceId, "state.changed", {
        path: "dashboard.dialogOpen",
        previous: false,
        current: true,
      });
    }

    socket.send(JSON.stringify({ op: "snapshot", snapshot: snapshot() }));

    socket.send(JSON.stringify({ op: "action.done", commandId, traceId }));
  });
});

beforeEach(() => {
  state = { projectCount: 0, dialogOpen: false };

  clicks = [];
});

afterAll(async () => {
  socket.close();

  await hub.close();
});

describe("scenario service", () => {
  it("rejects an invalid document before touching the page", async () => {
    const result = await scenarioFor(sessionId, {
      name: "no verification",
      steps: [{ kind: "click", target: "dialog.open" }],
    });

    expect(result.status).toBe(400);
    expect(clicks).toEqual([]);
  });

  it("runs a verified scenario and reports each step", async () => {
    const result = await scenarioFor(sessionId, {
      name: "confirm a dialog",
      steps: [
        { kind: "click", target: "dialog.open" },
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
    });

    expect(result.status).toBe(200);
    expect(result.body.ok).toBe(true);
    expect(result.body.sessionId).toBe(sessionId);
    expect(result.body.steps).toHaveLength(4);
    expect(result.body.steps.every((step) => step.ok)).toBe(true);

    expect(result.body.steps.map((step) => step.kind)).toEqual([
      "click",
      "expect",
      "click",
      "expect",
    ]);

    expect(result.body.steps[0]?.traceId).toBeTruthy();
    expect(result.body.error).toBeUndefined();
    expect(clicks).toEqual(["dialog.open", "dialog.confirm"]);
  });

  it("stops at the first unmet expectation with the scenario index", async () => {
    const result = await scenarioFor(sessionId, {
      name: "wrong count",
      timeoutMs: 1_000,
      steps: [
        { kind: "click", target: "dialog.open" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        {
          kind: "expect",
          expect: { state: { "dashboard.projectCount": 99 } },
        },
        { kind: "click", target: "dialog.confirm" },
        {
          kind: "expect",
          expect: { state: { "dashboard.projectCount": 1 } },
        },
      ],
    });

    expect(result.body.ok).toBe(false);
    expect(result.body.steps).toHaveLength(3);
    expect(result.body.steps[2]?.ok).toBe(false);

    expect(result.body.steps[2]?.missing).toEqual([
      "state:dashboard.projectCount",
    ]);

    expect(result.body.error).toMatchObject({
      code: "expectation_timeout",
      stepIndex: 2,
      missing: ["state:dashboard.projectCount"],
    });

    expect(clicks).toEqual(["dialog.open"]);
  });

  it("reports a navigation that needs a window", async () => {
    const result = await scenarioFor(sessionId, {
      name: "navigate",
      steps: [
        { kind: "navigate", url: "http://127.0.0.1:5173/settings" },
        { kind: "click", target: "dialog.open" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
      ],
    });

    expect(result.body.ok).toBe(false);
    expect(result.body.steps).toHaveLength(1);
    expect(result.body.steps[0]?.kind).toBe("navigate");
    expect(result.body.steps[0]?.error?.code).toBe("host_unavailable");

    expect(result.body.error).toMatchObject({
      code: "host_unavailable",
      stepIndex: 0,
    });
  });

  it("attributes a state expectation on a black-box page to the expect step", async () => {
    hub.services.attachPage({
      id: "ses_black",
      mode: "human",
      url: "http://127.0.0.1:5173/black",
    });

    const result = await scenarioFor("ses_black", {
      name: "black-box state",
      steps: [
        { kind: "click", target: "#load" },
        {
          kind: "expect",
          expect: { state: { "dashboard.projectCount": 1 } },
        },
      ],
    });

    expect(result.body.ok).toBe(false);
    expect(result.body.steps).toHaveLength(1);

    expect(result.body.steps[0]).toMatchObject({
      index: 1,
      kind: "expect",
      ok: false,
      error: { code: "unsupported_without_runtime" },
    });

    expect(result.body.error).toMatchObject({
      code: "unsupported_without_runtime",
      stepIndex: 1,
    });
  });
});
