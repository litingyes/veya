import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { startApp, stop, workspaceRoot } from "./app.test-utils.ts";

const exec = promisify(execFile);

const page = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>CLI page</title></head>
  <body>
    <main>
      <h1>CLI page</h1>
      <button id="load">Load data</button>
      <p>Ready</p>
    </main>
    <script>
      document.getElementById("load").addEventListener("click", async () => {
        const response = await fetch("/api/data");
        await response.text();
        document.querySelector("p").textContent = "Failed";
      });
    </script>
  </body>
</html>`;

let server: Server;
let app: Awaited<ReturnType<typeof startApp>>;
let runtimeFile = "";

interface CliResult {
  ok: boolean;
  [key: string]: unknown;
}

const shotPath = path.join(workspaceRoot(), ".veya", "e2e", "cli-shot.png");

let status: {
  discovery: { source: string };
  health: { ok: boolean; protocolVersion: string };
  sessions: unknown[];
  capabilities: { app: { name: string } };
};

let context: {
  capabilities: { evidence: string };
  outline: unknown[];
};

let survey: { counts: { controls: number }; notes: string[] };
let performed: CliResult;
let scenario: { ok: boolean; steps: Array<{ kind: string; ok: boolean }> };
let failedScenario: { code: number; stdout: string; stderr: string };
let shotOutput = "";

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
    server.listen(5197, "127.0.0.1", resolve);
  });

  app = await startApp("http://127.0.0.1:5197/", 7319, {
    waitForPage: true,
  });

  await app.ready;

  runtimeFile = path.join(workspaceRoot(), ".veya", "e2e", "runtime-7319.json");

  status = await jsonCli(["status"]);

  context = await jsonCli(["context"]);

  survey = await jsonCli(["survey"]);

  performed = await jsonCli([
    "perform",
    "--steps",
    JSON.stringify([
      { kind: "click", target: "#load" },
      {
        kind: "expect",
        expect: { events: ["network.request.completed"] },
      },
    ]),
    "--timeout-ms",
    "4000",
  ]);

  shotOutput = await cli(["screenshot", "--out", shotPath]);

  const scenarioPath = path.join(
    workspaceRoot(),
    ".veya",
    "e2e",
    "cli-scenario.json",
  );

  const failedPath = path.join(
    workspaceRoot(),
    ".veya",
    "e2e",
    "cli-scenario-failed.json",
  );

  await writeFile(
    scenarioPath,
    JSON.stringify({
      name: "load data",
      timeoutMs: 4_000,
      steps: [
        { kind: "click", target: "#load" },
        { kind: "expect", expect: { events: ["network.request.completed"] } },
      ],
    }),
    "utf8",
  );

  await writeFile(
    failedPath,
    JSON.stringify({
      name: "never raises",
      timeoutMs: 1_000,
      steps: [
        { kind: "click", target: "#load" },
        { kind: "expect", expect: { events: ["signal.raised"] } },
      ],
    }),
    "utf8",
  );

  scenario = await jsonCli(["scenario", "--file", scenarioPath]);

  failedScenario = await cliFailure(["scenario", "--file", failedPath]);
});

afterAll(async () => {
  stop(app?.process);

  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

async function cli(args: string[]) {
  const { stdout } = await exec(
    path.join(workspaceRoot(), "node_modules/.bin/vpx"),
    ["packages/cli/src/bin.ts", ...args, "--runtime-file", runtimeFile],
    {
      cwd: workspaceRoot(),
      maxBuffer: 4 * 1024 * 1024,
    },
  );

  return stdout;
}

async function jsonCli(args: string[]) {
  return JSON.parse(await cli([...args, "--json"]));
}

async function cliFailure(args: string[]) {
  try {
    await exec(
      path.join(workspaceRoot(), "node_modules/.bin/vpx"),
      ["packages/cli/src/bin.ts", ...args, "--runtime-file", runtimeFile],
      {
        cwd: workspaceRoot(),
        maxBuffer: 4 * 1024 * 1024,
      },
    );

    return { code: 0, stdout: "", stderr: "" };
  } catch (error) {
    const failure =
      typeof error === "object" && error !== null
        ? Object.fromEntries(Object.entries(error))
        : {};

    const code = failure.code;
    const stdout = failure.stdout;
    const stderr = failure.stderr;

    return {
      code: typeof code === "number" ? code : 1,
      stdout: typeof stdout === "string" ? stdout : "",
      stderr: typeof stderr === "string" ? stderr : "",
    };
  }
}

describe("veya cli", () => {
  it("finds the running app through the discovery file", () => {
    expect(status.discovery.source).toBe("file");
    expect(status.health).toMatchObject({ ok: true, protocolVersion: "0.1" });
    expect(status.sessions.length).toBeGreaterThanOrEqual(2);
    expect(status.capabilities.app.name).toBe("Veya");
  });

  it("reads a black-box brief and a survey", () => {
    expect(context.capabilities.evidence).toBe("black-box");
    expect(context.outline.length).toBeGreaterThan(2);
    expect(survey.counts.controls).toBeGreaterThan(0);
    expect(survey.notes.join(" ")).toContain("Black-box");
  });

  it("performs a verified flow", () => {
    expect(performed.ok).toBe(true);

    const observed = Array.isArray(performed.observed)
      ? performed.observed
      : [];

    expect(observed.map((event: { type: string }) => event.type)).toEqual([
      "network.request.started",
      "network.request.completed",
    ]);
  });

  it("writes a screenshot through the hub", async () => {
    expect(shotOutput.trim()).toBe(shotPath);

    expect((await readFile(shotPath)).byteLength).toBeGreaterThan(0);

    expect((await stat(shotPath)).size).toBeGreaterThan(0);
  });

  it("runs a scenario file", () => {
    expect(scenario.ok).toBe(true);
    expect(scenario.steps).toHaveLength(2);
    expect(scenario.steps[1]?.kind).toBe("expect");
  });

  it("exits 1 when a scenario does not verify", () => {
    expect(failedScenario.code).toBe(1);
    expect(failedScenario.stdout).toContain("step 1 (expect)");
    expect(failedScenario.stdout).toContain("event:signal.raised");
  });
});
