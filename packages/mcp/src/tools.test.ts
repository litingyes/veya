import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebSocket } from "ws";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { type Snapshot } from "@veya/protocol";
import { startHub } from "@veya/hub";
import { createHubOperations } from "./operations.ts";
import { defineVeyaTools } from "./tools.ts";

function textOf(raw: unknown) {
  if (typeof raw === "string") {
    return raw;
  }

  if (ArrayBuffer.isView(raw)) {
    return Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).toString(
      "utf8",
    );
  }

  return "";
}

const snapshot: Snapshot = {
  protocolVersion: "0.1",
  sessionId: "ses_mcp",
  capturedAt: 1_000,
  url: "http://127.0.0.1:5173/",
  route: "/",
  viewport: { width: 1440, height: 900, dpr: 1 },
  components: [
    {
      id: "dashboard.revenue",
      type: "RevenueChart",
      name: "RevenueChart",
      status: "mounted",
      visible: true,
      loading: true,
      dataStatus: "loading",
      source: { file: "src/features/revenue/RevenueChart.tsx", line: 35 },
    },
  ],
  outline: [
    {
      ref: "outline_1",
      tag: "button",
      role: "button",
      name: "Create project",
      selector: "#create",
      bounds: { x: 8, y: 8, width: 80, height: 24 },
      state: { visible: true },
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
  channel: { runtime: true, cdp: false },
};

let hub: Awaited<ReturnType<typeof startHub>>;
let socket: WebSocket;
let client: Client;

beforeAll(async () => {
  hub = await startHub({ port: 0, dataDir: ".veya/mcp-test" });

  socket = new WebSocket(`${hub.url.replace("http", "ws")}/v1/runtime`);

  await once(socket, "open");

  const welcomed = once(socket, "message");

  socket.send(
    JSON.stringify({
      op: "hello",
      session: {
        id: "ses_mcp",
        url: "http://127.0.0.1:5173/",
        route: "/",
        mode: "human",
        channel: { status: { runtime: true, cdp: false } },
        viewport: { width: 1440, height: 900, dpr: 1 },
        startedAt: 1,
      },
    }),
  );

  await welcomed;

  const snapshotAck = once(socket, "message");

  socket.send(JSON.stringify({ op: "snapshot", snapshot }));

  await snapshotAck;

  const eventAck = once(socket, "message");

  socket.send(
    JSON.stringify({
      op: "event",
      event: {
        id: "evt_1",
        seq: 1,
        sessionId: "ses_mcp",
        traceId: "trc_1",
        spanId: "spn_1",
        t: 1_000,
        source: "runtime",
        type: "state.changed",
        payload: { path: "dashboard.projectCount", current: 0 },
      },
    }),
  );

  await eventAck;

  let clickSeq = 0;

  socket.on("message", (raw) => {
    const message = JSON.parse(textOf(raw));

    if (message.op !== "action.click") {
      return;
    }

    clickSeq += 1;

    const traceId = `trc_${message.commandId}`;

    socket.send(
      JSON.stringify({
        op: "event",
        event: {
          id: `evt_click_${clickSeq}`,
          seq: 100 + clickSeq,
          sessionId: "ses_mcp",
          traceId,
          spanId: `spn_click_${clickSeq}`,
          t: 1_000 + clickSeq,
          source: "runtime",
          type: "state.changed",
          payload: {
            path: "dashboard.projectCount",
            previous: 0,
            current: 1,
          },
        },
      }),
    );

    socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: {
          ...snapshot,
          capturedAt: 2_000 + clickSeq,
          state: { dashboard: { projectCount: 1 } },
        },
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

  const ops = createHubOperations({ services: hub.services, baseUrl: hub.url });
  const server = new McpServer({ name: "veya-test", version: "0.1" });

  defineVeyaTools(server, ops);

  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  client = new Client({ name: "veya-test-client", version: "0.1" });

  await server.connect(serverTransport);

  await client.connect(clientTransport);
});

afterAll(async () => {
  await client.close();

  socket.close();

  await hub.close();
});

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });

  const content: unknown = result.content;
  const first = Array.isArray(content) ? content.at(0) : null;

  const text =
    first && typeof first === "object" && "text" in first ? first.text : null;

  return typeof text === "string" ? JSON.parse(text) : null;
}

describe("veya mcp tools", () => {
  it("lists the fourteen tools an agent gets", async () => {
    const tools = await client.listTools();

    expect(tools.tools.map((tool) => tool.name).toSorted()).toEqual([
      "veya_capabilities",
      "veya_context",
      "veya_events",
      "veya_inspect",
      "veya_navigate",
      "veya_perform",
      "veya_scenario",
      "veya_screenshot",
      "veya_sessions",
      "veya_signals",
      "veya_state",
      "veya_survey",
      "veya_trace",
      "veya_visual",
    ]);

    const perform = tools.tools.find((tool) => tool.name === "veya_perform");

    expect(perform?.inputSchema.required).toEqual(["steps"]);
    expect(perform?.inputSchema.properties).toHaveProperty("steps");
    expect(perform?.inputSchema.properties).not.toHaveProperty("target");

    const scenario = tools.tools.find((tool) => tool.name === "veya_scenario");

    expect(scenario?.inputSchema.required).toEqual(["name", "steps"]);
    expect(scenario?.inputSchema.properties).toHaveProperty("steps");
    expect(scenario?.inputSchema.properties).toHaveProperty("timeoutMs");

    const visual = tools.tools.find((tool) => tool.name === "veya_visual");

    expect(visual?.inputSchema.required).toEqual(["reference", "targets"]);
    expect(visual?.inputSchema.properties).toHaveProperty("tolerancePx");
  });

  it("describes itself and maps the page", async () => {
    const capabilities = await call("veya_capabilities");

    expect(capabilities.protocol).toBe("0.1");
    expect(capabilities.tools).toHaveLength(14);
    expect(capabilities.channels.runtime).toBe("optional");
    expect(capabilities.limits.scenarioSteps).toBe(24);

    const survey = await call("veya_survey");

    expect(survey.counts.elements).toBe(1);
    expect(survey.controls[0]?.selector).toBe("#create");
    expect(survey.capabilities.evidence).toBe("white-box");
  });

  it("returns the semantic snapshot with source locations", async () => {
    const inspection = await call("veya_inspect");

    expect(inspection.components[0].source.file).toBe(
      "src/features/revenue/RevenueChart.tsx",
    );

    expect(inspection.channel).toEqual({ runtime: true, cdp: false });
  });

  it("reads one state path and the evidence stream", async () => {
    const count = await call("veya_state", { path: "dashboard.projectCount" });

    const events = await call("veya_events", { limit: 10 });

    expect(count).toBe(0);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe("state.changed");
  });

  it("evaluates the rules for the session", async () => {
    const signals = await call("veya_signals");

    expect(signals).toHaveLength(9);

    expect(signals.map((signal: { rule: string }) => signal.rule)).toContain(
      "R004",
    );
  });

  it("answers a visual comparison without a window to compare", async () => {
    const report = await call("veya_visual", {
      sessionId: "ses_mcp",
      reference: "http://127.0.0.1:5173/?reference=1",
      targets: [{ target: "dashboard.revenue" }],
    });

    expect(report.ok).toBe(false);
    expect(report.error.code).toBe("host_unavailable");

    const rejected = await client.callTool({
      name: "veya_visual",
      arguments: {
        reference: "http://127.0.0.1:5173/",
        targets: [],
      },
    });

    expect(rejected.isError).toBe(true);
  });

  it("returns a budgeted context baseline and then a diff", async () => {
    const baseline = await call("veya_context", { maxBytes: 4_096 });

    expect(baseline.baseline).toBe(true);
    expect(baseline.cursor).toBeTruthy();

    expect(baseline.components[0].source.file).toBe(
      "src/features/revenue/RevenueChart.tsx",
    );

    expect(baseline.budget.maxBytes).toBe(4_096);

    const eventAck = once(socket, "message");

    socket.send(
      JSON.stringify({
        op: "event",
        event: {
          id: "evt_2",
          seq: 2,
          sessionId: "ses_mcp",
          traceId: "trc_2",
          spanId: "spn_2",
          t: 2_000,
          source: "runtime",
          type: "state.changed",
          payload: {
            path: "dashboard.projectCount",
            previous: 0,
            current: 1,
          },
        },
      }),
    );

    await eventAck;

    const snapshotAck = once(socket, "message");

    socket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: {
          ...snapshot,
          capturedAt: 2_000,
          state: { dashboard: { projectCount: 1 } },
        },
      }),
    );

    await snapshotAck;

    const diff = await call("veya_context", { since: baseline.cursor });

    expect(diff.baseline).toBe(false);

    expect(
      diff.changes.state.some(
        (change: { path: string }) => change.path === "dashboard.projectCount",
      ),
    ).toBe(true);

    expect(
      diff.changes.events.some((event: { seq: number }) => event.seq === 2),
    ).toBe(true);

    const unknown = await call("veya_context", { since: "ctx_missing" });

    expect(unknown).toMatchObject({
      baseline: true,
      baselineReason: "cursor_unavailable",
    });

    const budgeted = await call("veya_context", { maxBytes: 1_024 });

    expect(budgeted.budget.usedBytes).toBeLessThanOrEqual(1_024);
  });

  it("performs a verified step list", async () => {
    const result = await call("veya_perform", {
      sessionId: "ses_mcp",
      steps: [
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: {
            events: ["state.changed"],
            state: { "dashboard.projectCount": 1 },
          },
        },
      ],
      timeoutMs: 1_000,
    });

    expect(result.ok).toBe(true);
    expect(result.steps).toHaveLength(2);
    expect(result.steps[1].ok).toBe(true);
    expect(result.traceId).toBe("trc_cmd_1");

    expect(result.stateChanges).toEqual([
      { path: "dashboard.projectCount", previous: 0, current: 1 },
    ]);
  });

  it("refuses an expectation that never holds", async () => {
    const result = await call("veya_perform", {
      sessionId: "ses_mcp",
      steps: [
        { kind: "click", target: "project.create" },
        { kind: "expect", expect: { events: ["signal.raised"] } },
      ],
      timeoutMs: 100,
    });

    expect(result.ok).toBe(false);
    expect(result.error.stepIndex).toBe(1);
    expect(result.error.missing).toEqual(["event:signal.raised"]);
    expect(result.steps).toHaveLength(2);
  });

  it("runs a scenario through the tool surface", async () => {
    const report = await call("veya_scenario", {
      sessionId: "ses_mcp",
      name: "count a project",
      timeoutMs: 1_000,
      steps: [
        { kind: "click", target: "#create" },
        {
          kind: "expect",
          expect: {
            events: ["state.changed"],
            state: { "dashboard.projectCount": 1 },
          },
        },
      ],
    });

    expect(report.ok).toBe(true);
    expect(report.steps).toHaveLength(2);

    expect(report.steps.map((step: { kind: string }) => step.kind)).toEqual([
      "click",
      "expect",
    ]);

    expect(report.error).toBeUndefined();

    const rejected = await client.callTool({
      name: "veya_scenario",
      arguments: {
        name: "unverified",
        steps: [{ kind: "click", target: "#create" }],
      },
    });

    expect(rejected.isError).toBe(true);
  });

  it("rejects a step list that does not start with a click", async () => {
    const rejected = await client.callTool({
      name: "veya_perform",
      arguments: {
        steps: [{ kind: "expect", expect: { events: ["state.changed"] } }],
      },
    });

    expect(rejected.isError).toBe(true);
  });

  it("defaults to the agent session when one exists", async () => {
    const agentSocket = new WebSocket(
      `${hub.url.replace("http", "ws")}/v1/runtime`,
    );

    await once(agentSocket, "open");

    const welcomed = once(agentSocket, "message");

    agentSocket.send(
      JSON.stringify({
        op: "hello",
        session: {
          id: "ses_mcp_agent",
          url: "http://127.0.0.1:5173/agent",
          route: "/agent",
          mode: "agent",
          channel: { status: { runtime: true, cdp: false } },
          viewport: { width: 1_440, height: 900, dpr: 1 },
          startedAt: 2,
        },
      }),
    );

    await welcomed;

    const snapshotAck = once(agentSocket, "message");

    agentSocket.send(
      JSON.stringify({
        op: "snapshot",
        snapshot: {
          ...snapshot,
          sessionId: "ses_mcp_agent",
          capturedAt: 3_000,
          components: [
            {
              ...snapshot.components[0],
              id: "agent.panel",
              type: "AgentPanel",
            },
          ],
        },
      }),
    );

    await snapshotAck;

    const inspection = await call("veya_inspect");

    expect(inspection.sessionId).toBe("ses_mcp_agent");
    expect(inspection.components[0].id).toBe("agent.panel");

    const human = await call("veya_inspect", { sessionId: "ses_mcp" });

    expect(human.sessionId).toBe("ses_mcp");

    const sessions = await call("veya_sessions");

    expect(
      sessions.some((session: { mode: string }) => session.mode === "agent"),
    ).toBe(true);

    agentSocket.close();
  });

  it("fails a tool call pointed at a session that does not exist", async () => {
    const result = await client.callTool({
      name: "veya_inspect",
      arguments: { sessionId: "ses_missing" },
    });

    expect(result.isError).toBe(true);
  });
});
