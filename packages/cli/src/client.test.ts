import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { CliError, createClient } from "./client.ts";

let server: Server;
let base = "";
let contextQuery = "";

beforeAll(async () => {
  server = createServer((request, response) => {
    response.setHeader("content-type", "application/json");

    if (request.url?.startsWith("/v1/sessions/ses_1/context")) {
      contextQuery = request.url;

      response.end(
        JSON.stringify({
          context: {
            baseline: true,
            capabilities: { evidence: "black-box" },
          },
        }),
      );

      return;
    }

    if (request.url === "/v1/health") {
      response.end(
        JSON.stringify({ ok: true, protocolVersion: "0.1", sessions: 2 }),
      );

      return;
    }

    if (request.url === "/v1/sessions") {
      response.end(
        JSON.stringify({
          sessions: [
            {
              id: "ses_1",
              mode: "agent",
              evidence: "black-box",
              replacedBy: null,
              startedAt: 1,
            },
          ],
        }),
      );

      return;
    }

    if (request.url === "/v1/capabilities") {
      response.end(
        JSON.stringify({
          app: { name: "Veya", version: "0.1.0" },
          protocol: "0.1",
          sessions: 1,
          channels: { cdp: true, runtime: "optional" },
          signals: [],
          limits: {
            contextBytes: { default: 8192, max: 65536 },
            outlineElements: 80,
            performSteps: 12,
            visualTargets: 4,
          },
        }),
      );

      return;
    }

    response.statusCode = 404;

    response.end(JSON.stringify({ error: { message: "No session" } }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("The test server did not bind");
  }

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

describe("cli client", () => {
  it("reads health and capabilities", async () => {
    const client = createClient(base);

    await expect(client.health()).resolves.toMatchObject({
      ok: true,
      protocolVersion: "0.1",
    });

    await expect(client.capabilities()).resolves.toMatchObject({
      app: { name: "Veya", version: "0.1.0" },
    });
  });

  it("passes context cursors and budgets as query parameters", async () => {
    const client = createClient(base);

    const context = await client.context("ses_1", {
      since: "ctx_7",
      maxBytes: 2_048,
    });

    expect(context).toMatchObject({ baseline: true });

    expect(contextQuery).toBe(
      "/v1/sessions/ses_1/context?since=ctx_7&maxBytes=2048",
    );
  });

  it("surfaces an HTTP error with its message", async () => {
    const client = createClient(base);

    await expect(client.survey("ses_missing")).rejects.toMatchObject({
      code: "http_error",
      message: "No session",
    });

    await expect(client.survey("ses_missing")).rejects.toBeInstanceOf(CliError);
  });
});
