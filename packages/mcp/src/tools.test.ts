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
  it("lists the ten tools an agent gets", async () => {
    const tools = await client.listTools();

    expect(tools.tools.map((tool) => tool.name).toSorted()).toEqual([
      "veya_context",
      "veya_events",
      "veya_inspect",
      "veya_navigate",
      "veya_perform",
      "veya_screenshot",
      "veya_sessions",
      "veya_signals",
      "veya_state",
      "veya_trace",
    ]);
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

    expect(signals).toHaveLength(8);

    expect(signals.map((signal: { rule: string }) => signal.rule)).toContain(
      "R004",
    );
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
