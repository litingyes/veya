import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { hubJson, startApp, stop, type Ready } from "./app.test-utils.ts";

interface SessionRow {
  id: string;
  mode: string;
  origin: string;
  evidence: string;
  runtime: boolean;
  cdp: boolean;
  replacedBy: string | null;
}

interface OutlineRow {
  role: string;
  name?: string;
  selector: string;
  text?: string;
}

interface ContextRow {
  capabilities: {
    evidence: string;
    runtime: boolean;
    cdp: boolean;
    outline: boolean;
  };
  outline?: OutlineRow[];
  diagnostics: {
    failedRequests: Array<{ requestId: string; status?: number; url: string }>;
  };
}

interface SnapshotRow {
  channel: { runtime: boolean; cdp: boolean };
  outline?: OutlineRow[];
  diagnostics: ContextRow["diagnostics"];
}

interface SignalRow {
  rule: string;
  status: string;
  summary: string;
}

interface ScenarioRow {
  ok: boolean;
  steps: Array<{
    index: number;
    kind: string;
    ok: boolean;
    artifactId?: string;
    error?: { code: string };
  }>;
  error?: {
    code: string;
    stepIndex?: number;
  };
}

const page = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Plain page</title></head>
  <body>
    <nav aria-label="Main"><a href="/about">About</a></nav>
    <main>
      <h1>Plain page</h1>
      <button id="load">Load data</button>
      <p class="msg">Ready</p>
    </main>
    <script>
      document.getElementById("load").addEventListener("click", async () => {
        const response = await fetch("/api/data");
        await response.text();
        document.querySelector(".msg").textContent = response.ok ? "Loaded" : "Failed";
      });
    </script>
  </body>
</html>`;

let server: Server;
let app: Awaited<ReturnType<typeof startApp>>;
let ready: Ready;
let sessionId = "";

beforeAll(async () => {
  server = createServer((request, response) => {
    response.setHeader("cache-control", "no-store");

    if (request.url === "/api/data") {
      response.statusCode = 404;

      response.setHeader("content-type", "application/json");

      response.end('{"error":true}');

      return;
    }

    response.statusCode = 200;

    response.setHeader("content-type", "text/html; charset=utf-8");

    response.end(page);
  });

  await new Promise<void>((resolve) => {
    server.listen(5198, "127.0.0.1", resolve);
  });

  app = await startApp("http://127.0.0.1:5198/", 7318, {
    waitForPage: true,
  });

  ready = await app.ready;

  const payload = await hubJson(ready.hub, "/v1/sessions");

  const rows: SessionRow[] = JSON.parse(JSON.stringify(payload.sessions));

  sessionId = rows.find((session) => session.mode === "agent")?.id ?? "";
});

afterAll(async () => {
  stop(app?.process);

  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

async function snapshot() {
  const payload = await hubJson(ready.hub, `/v1/sessions/${sessionId}`);

  const snap: SnapshotRow = JSON.parse(JSON.stringify(payload.snapshot));

  return snap;
}

async function context() {
  const payload = await hubJson(ready.hub, `/v1/sessions/${sessionId}/context`);

  const doc: ContextRow = JSON.parse(JSON.stringify(payload.context));

  return doc;
}

async function command(body: unknown) {
  return hubJson(ready.hub, `/v1/sessions/${sessionId}/commands`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ command: body }),
  });
}

async function scenario(body: unknown) {
  const payload = await hubJson(
    ready.hub,
    `/v1/sessions/${sessionId}/scenario`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  const report: ScenarioRow = JSON.parse(JSON.stringify(payload));

  return report;
}

describe("black-box sessions", () => {
  it("creates a session for a page without the runtime", async () => {
    const payload = await hubJson(ready.hub, "/v1/sessions");

    const rows: SessionRow[] = JSON.parse(JSON.stringify(payload.sessions));
    const agent = rows.find((session) => session.id === sessionId);

    expect(sessionId).not.toBe("");
    expect(agent?.origin).toBe("host");
    expect(agent?.evidence).toBe("black-box");
    expect(agent?.runtime).toBe(false);
    expect(agent?.cdp).toBe(true);
    expect(agent?.replacedBy).toBeNull();

    const snap = await snapshot();

    expect(snap.channel).toEqual({ runtime: false, cdp: true });
    expect(snap.outline?.length).toBeGreaterThan(3);

    const button = snap.outline?.find((node) => node.name === "Load data");

    expect(button?.role).toBe("button");
    expect(button?.selector).toBe("#load");
  });

  it("carries capabilities and the page outline in the brief", async () => {
    const brief = await context();

    expect(brief.capabilities).toEqual({
      evidence: "black-box",
      runtime: false,
      cdp: true,
      components: false,
      state: false,
      source: false,
      outline: true,
    });

    expect(brief.outline?.some((node) => node.name === "Plain page")).toBe(
      true,
    );
  });

  it("clicks a CSS selector and records the failed request", async () => {
    const result = await command({
      kind: "perform",
      steps: [
        { kind: "click", target: "#load" },
        {
          kind: "expect",
          expect: { events: ["network.request.completed"] },
        },
      ],
      timeoutMs: 4_000,
    });

    expect(result.ok).toBe(true);
    expect(result.steps).toHaveLength(2);

    const snap = await snapshot();

    const failed = snap.diagnostics.failedRequests;

    expect(failed.some((request) => request.status === 404)).toBe(true);

    const evaluated = await hubJson(
      ready.hub,
      `/v1/sessions/${sessionId}/signals`,
      { method: "POST", headers: { "content-type": "application/json" } },
    );

    const signals: SignalRow[] = JSON.parse(JSON.stringify(evaluated.signals));

    const failing = signals.filter((signal) => signal.status === "fail");

    expect(failing.some((signal) => signal.rule === "R003")).toBe(true);

    const notApplicable = signals.filter(
      (signal) =>
        (signal.rule === "R004" || signal.rule === "R008") &&
        signal.summary.includes("no Veya runtime"),
    );

    expect(notApplicable.map((signal) => signal.rule).toSorted()).toEqual([
      "R004",
      "R008",
    ]);
  });

  it("refuses a state expectation without the runtime", async () => {
    const result = await command({
      kind: "perform",
      steps: [
        { kind: "click", target: "#load" },
        { kind: "expect", expect: { state: { dashboard: { open: true } } } },
      ],
      timeoutMs: 1_000,
    });

    expect(result.ok).toBe(false);
    expect(result.error.code).toBe("unsupported_without_runtime");
    expect(result.observed).toEqual([]);
  });

  it("captures a screenshot of the page", async () => {
    const result = await command({ kind: "screenshot" });

    expect(result.ok).toBe(true);
    expect(result.evidence.screenshotArtifactId).toBeTruthy();

    const artifact = await fetch(
      `${ready.hub}/v1/artifacts/${result.evidence.screenshotArtifactId}`,
    );

    expect(artifact.status).toBe(200);
    expect(artifact.headers.get("content-type")).toBe("image/png");

    expect((await artifact.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  it("runs a scenario on a black-box page and refuses state checks", async () => {
    const report = await scenario({
      name: "load data",
      timeoutMs: 4_000,
      steps: [
        { kind: "navigate", url: "http://127.0.0.1:5198/" },
        { kind: "resize", width: 1_024, height: 768 },
        { kind: "click", target: "#load" },
        { kind: "expect", expect: { events: ["network.request.completed"] } },
        { kind: "screenshot", label: "loaded" },
      ],
    });

    expect(report.ok).toBe(true);

    expect(report.steps.map((step) => step.kind)).toEqual([
      "navigate",
      "resize",
      "click",
      "expect",
      "screenshot",
    ]);

    const shot = report.steps.find((step) => step.kind === "screenshot");

    expect(shot?.artifactId).toBeTruthy();

    const artifact = await fetch(
      `${ready.hub}/v1/artifacts/${shot?.artifactId}`,
    );

    expect(artifact.status).toBe(200);
    expect(artifact.headers.get("content-type")).toBe("image/png");

    const refused = await scenario({
      name: "state on black-box",
      timeoutMs: 1_000,
      steps: [
        { kind: "click", target: "#load" },
        { kind: "expect", expect: { state: { "dashboard.open": true } } },
      ],
    });

    expect(refused.ok).toBe(false);
    expect(refused.steps).toHaveLength(1);
    expect(refused.steps[0]?.index).toBe(1);
    expect(refused.steps[0]?.error?.code).toBe("unsupported_without_runtime");

    expect(refused.error).toMatchObject({
      code: "unsupported_without_runtime",
      stepIndex: 1,
    });
  });
});
