import { readFile } from "node:fs/promises";
import { type IncomingMessage, type ServerResponse } from "node:http";
import {
  CONTEXT_BUDGET,
  commandSchema,
  scenarioSchema,
  visualRequestSchema,
} from "@veya/protocol";
import { type FallbackHandler } from "../config.ts";
import { type HubServices } from "../services.ts";

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;

  res.setHeader("content-type", "application/json");

  res.end(JSON.stringify(body));
}

function fail(res: ServerResponse, status: number, message: string) {
  sendJson(res, status, { error: { code: status, message } });
}

async function readJson(req: IncomingMessage) {
  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk));
  }

  return chunks.length === 0
    ? {}
    : JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function asRecord(value: unknown) {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function viewportOf(body: unknown) {
  const viewport = asRecord(asRecord(body)?.viewport);
  const width = viewport?.width;
  const height = viewport?.height;

  return typeof width === "number" && typeof height === "number"
    ? { width, height }
    : undefined;
}

function contextQueryOf(url: URL) {
  const since = url.searchParams.get("since") || undefined;
  const raw = url.searchParams.get("maxBytes");

  if (since && since.length > 80) {
    return null;
  }

  if (raw === null) {
    return since ? { since } : {};
  }

  const maxBytes = Number(raw);

  if (
    !Number.isInteger(maxBytes) ||
    maxBytes < CONTEXT_BUDGET.min ||
    maxBytes > CONTEXT_BUDGET.max
  ) {
    return null;
  }

  return { ...(since ? { since } : {}), maxBytes };
}

function queryOf(url: URL) {
  const limit = url.searchParams.get("limit");
  const since = url.searchParams.get("since");

  return {
    ...(since ? { since: Number(since) } : {}),
    ...(url.searchParams.get("type")
      ? { type: url.searchParams.get("type") ?? undefined }
      : {}),
    ...(url.searchParams.get("trace")
      ? { trace: url.searchParams.get("trace") ?? undefined }
      : {}),
    ...(limit ? { limit: Number(limit) } : {}),
  };
}

export async function handleRequest(
  services: HubServices,
  fallback: FallbackHandler | undefined,
  req: IncomingMessage,
  res: ServerResponse,
) {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const segments = url.pathname.split("/").filter(Boolean);
  const method = req.method ?? "GET";

  if (segments[0] !== "v1" && fallback && (await fallback(req, res))) {
    return;
  }

  if (segments[0] !== "v1") {
    fail(res, 404, `No route for ${url.pathname}`);

    return;
  }

  if (segments[1] === "health") {
    sendJson(res, 200, services.health());

    return;
  }

  if (segments[1] === "capabilities") {
    sendJson(res, 200, services.capabilities());

    return;
  }

  if (segments[1] === "artifacts" && segments[2]) {
    try {
      const bytes = await readFile(services.artifact(segments[2]));

      res.writeHead(200, { "content-type": "image/png" });

      res.end(bytes);
    } catch {
      fail(res, 404, "No artifact with that id");
    }

    return;
  }

  if (segments[1] !== "sessions") {
    fail(res, 404, `No route for ${url.pathname}`);

    return;
  }

  if (!segments[2]) {
    sendJson(res, 200, { sessions: services.sessions() });

    return;
  }

  const id = segments[2];
  const record = services.record(id);

  if (!record) {
    fail(res, 404, `No session ${id}`);

    return;
  }

  if (!segments[3] && method === "GET") {
    sendJson(res, 200, {
      session: record.session,
      snapshot: record.snapshot,
      visual: record.visual,
      replacedBy: record.replacedBy,
    });

    return;
  }

  if (segments[3] === "survey") {
    sendJson(res, 200, { survey: services.survey(id) });

    return;
  }

  if (segments[3] === "events") {
    sendJson(res, 200, { events: services.events(id, queryOf(url)) });

    return;
  }

  if (segments[3] === "context") {
    const query = contextQueryOf(url);

    if (!query) {
      fail(res, 400, "since or maxBytes is invalid");

      return;
    }

    try {
      sendJson(res, 200, { context: services.context(id, query) });
    } catch (error) {
      fail(res, 500, error instanceof Error ? error.message : "Context failed");
    }

    return;
  }

  if (segments[3] === "traces" && segments[4]) {
    const traceId = segments[4];

    const spans = services
      .events(id, { trace: traceId })
      .toSorted((left, right) => left.seq - right.seq);

    sendJson(res, 200, { traceId, spans });

    return;
  }

  if (segments[3] === "signals") {
    const viewport =
      method === "POST" ? viewportOf(await readJson(req)) : undefined;

    sendJson(res, 200, { signals: await services.signals(id, viewport) });

    return;
  }

  if (segments[3] === "visual" && method === "POST") {
    const body = await readJson(req);

    try {
      const request = visualRequestSchema.parse(body);

      sendJson(res, 200, await services.visual(id, request));
    } catch (error) {
      fail(
        res,
        400,
        error instanceof Error ? error.message : "Invalid visual request",
      );
    }

    return;
  }

  if (segments[3] === "scenario" && method === "POST") {
    const body = await readJson(req);

    try {
      const scenario = scenarioSchema.parse(body);

      sendJson(res, 200, await services.scenario(id, scenario));
    } catch (error) {
      fail(
        res,
        400,
        error instanceof Error ? error.message : "Invalid scenario",
      );
    }

    return;
  }

  if (segments[3] === "commands" && method === "POST") {
    const body = await readJson(req);

    try {
      const command = commandSchema.parse(body.command);

      const result = await services.command(id, command);

      sendJson(res, 200, result);
    } catch (error) {
      fail(
        res,
        400,
        error instanceof Error ? error.message : "Invalid command",
      );
    }

    return;
  }

  if (segments[3] === "stream") {
    services.stream(id, res);

    return;
  }

  fail(res, 404, `No route for ${url.pathname}`);
}
