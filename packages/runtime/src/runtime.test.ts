import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vite-plus/test";
import { type EventEnvelope } from "@veya/protocol";
import { createRuntime } from "./runtime.ts";

const endpoint = "http://127.0.0.1:5199/revenue";

const server = setupServer(
  http.get(endpoint, () =>
    HttpResponse.json({ error: "boom" }, { status: 500 }),
  ),
);

let active: ReturnType<typeof createRuntime> | null = null;

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterAll(() => {
  server.close();
});

beforeEach(() => {
  document.body.innerHTML =
    '<button data-veya-id="project.create" data-veya-loc="src/projects/create.tsx:12:4" data-veya-status="ready">Create project</button>';
});

afterEach(() => {
  active?.stop();

  active = null;
});

function started() {
  const runtime = createRuntime({ sessionId: "ses_test", traceIdleMs: 30_000 });

  active = runtime;

  runtime.start();

  return runtime;
}

function nextEvent(
  runtime: ReturnType<typeof createRuntime>,
  type: EventEnvelope["type"],
) {
  return new Promise<EventEnvelope>((resolve) => {
    const stop = runtime.subscribe((event) => {
      if (event.type === type) {
        stop();

        resolve(event);
      }
    });
  });
}

describe("runtime", () => {
  it("ties a click, its request and the state change to one trace", async () => {
    const runtime = started();
    const completed = nextEvent(runtime, "interaction.completed");
    const button = document.querySelector("button");

    button?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    const click = await completed;

    await fetch(endpoint);

    runtime.setState("dashboard.revenue", { status: "error" });

    const events = runtime.events();

    const interaction = events.find(
      (event) => event.type === "interaction.started",
    );

    const request = events.find(
      (event) => event.type === "network.request.completed",
    );

    const changed = events.find((event) => event.type === "state.changed");

    expect(interaction?.payload.componentId).toBe("project.create");
    expect(request?.payload.status).toBe(500);
    expect(request?.traceId).toBe(interaction?.traceId);
    expect(changed?.traceId).toBe(interaction?.traceId);
    expect(click.traceId).toBe(interaction?.traceId);
  });

  it("describes the component tree with sources", () => {
    const runtime = started();
    const button = document.querySelector("button");

    if (!button) {
      throw new Error("fixture button missing");
    }

    runtime.registerNode(
      { id: "project.create", type: "CreateProject", role: "primary-action" },
      button,
    );

    const snapshot = runtime.inspect();

    expect(snapshot.channel).toEqual({ runtime: true, cdp: false });

    expect(snapshot.components[0]?.source).toEqual({
      file: "src/projects/create.tsx",
      line: 12,
      column: 4,
    });

    expect(snapshot.state).toEqual({});
  });

  it("keeps a failing request in diagnostics", async () => {
    const runtime = started();

    await fetch(endpoint);

    const diagnostics = runtime.diagnostics();

    expect(diagnostics.failedRequests).toHaveLength(1);
    expect(diagnostics.failedRequests[0]?.status).toBe(500);
    expect(diagnostics.pendingRequests).toBe(0);
  });

  it("stays inert in a reference window", () => {
    const scope = window as Window & { veyaWindow?: { kind?: string } };

    scope.veyaWindow = { kind: "reference" };

    try {
      const runtime = createRuntime({
        sessionId: "ses_reference",
        hubUrl: "ws://127.0.0.1:5199/v1/runtime",
      });

      active = runtime;

      runtime.start();

      expect(runtime.events()).toEqual([]);
      expect(runtime.inspect().channel).toEqual({ runtime: true, cdp: false });
    } finally {
      delete scope.veyaWindow;
    }
  });
});
