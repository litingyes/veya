import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile, stat } from "node:fs/promises";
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
});
