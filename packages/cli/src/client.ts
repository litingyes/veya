import { type CapabilityManifest } from "@veya/protocol/capabilities";
import { type SurveyDocument } from "@veya/protocol/survey";
import {
  type ActionResult,
  type ContextDocument,
  type EventEnvelope,
  type Scenario,
  type ScenarioReport,
  type Signal,
  type Snapshot,
} from "@veya/protocol";

export class CliError extends Error {
  readonly code: string;
  readonly exitCode: number;

  constructor(code: string, message: string, exitCode = 1) {
    super(message);

    this.code = code;
    this.exitCode = exitCode;
  }
}

export interface CliSessionSummary {
  id: string;
  url: string;
  route: string;
  title?: string;
  mode: string;
  origin: "host" | "runtime";
  evidence: "black-box" | "white-box";
  startedAt: number;
  events: number;
  runtime: boolean;
  cdp: boolean;
  replacedBy: string | null;
}

export interface VeyaClient {
  health(): Promise<{ ok: boolean; protocolVersion: string; sessions: number }>;
  capabilities(): Promise<CapabilityManifest>;
  sessions(): Promise<CliSessionSummary[]>;
  detail(id: string): Promise<{ snapshot: Snapshot | null }>;
  context(
    id: string,
    options?: { since?: string; maxBytes?: number },
  ): Promise<ContextDocument | null>;
  survey(id: string): Promise<SurveyDocument | null>;
  signals(
    id: string,
    viewport?: { width: number; height: number },
  ): Promise<Signal[]>;
  events(
    id: string,
    query?: { type?: string; trace?: string; limit?: number },
  ): Promise<EventEnvelope[]>;
  trace(id: string, traceId: string): Promise<EventEnvelope[]>;
  command(id: string, command: unknown): Promise<ActionResult>;
  scenario(id: string, scenario: Scenario): Promise<ScenarioReport>;
  artifact(id: string): Promise<Uint8Array>;
}

function messageOf(body: unknown, fallback: string) {
  const value =
    typeof body === "object" && body !== null
      ? Object.fromEntries(Object.entries(body))
      : null;

  const error =
    value &&
    typeof value.error === "object" &&
    value.error !== null &&
    "message" in value.error
      ? value.error.message
      : null;

  return typeof error === "string" ? error : fallback;
}

export function createClient(hubUrl: string) {
  const base = hubUrl.replace(/\/$/u, "");

  const request = async (path: string, init?: RequestInit) => {
    let response: Response;

    try {
      response = await fetch(`${base}${path}`, init);
    } catch {
      throw new CliError(
        "app_unreachable",
        `Veya is not running at ${base}. Start the app and retry.`,
        2,
      );
    }

    const text = await response.text();

    const body = text ? JSON.parse(text) : null;

    if (!response.ok) {
      throw new CliError(
        "http_error",
        messageOf(body, `${response.status} ${response.statusText}`),
      );
    }

    return body;
  };

  const get = (path: string) => request(path);

  const post = (path: string, body: unknown) =>
    request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  const client: VeyaClient = {
    health: async () => get("/v1/health"),
    capabilities: async () => get("/v1/capabilities"),
    sessions: async () => {
      const body = await get("/v1/sessions");

      const value =
        typeof body === "object" && body !== null
          ? Object.fromEntries(Object.entries(body))
          : {};

      return Array.isArray(value.sessions) ? value.sessions : [];
    },
    detail: async (id) => get(`/v1/sessions/${encodeURIComponent(id)}`),
    context: async (id, options = {}) => {
      const query = new URLSearchParams();

      if (options.since) {
        query.set("since", options.since);
      }

      if (options.maxBytes !== undefined) {
        query.set("maxBytes", String(options.maxBytes));
      }

      const suffix = query.size > 0 ? `?${query.toString()}` : "";

      const body = await get(
        `/v1/sessions/${encodeURIComponent(id)}/context${suffix}`,
      );

      return body.context;
    },
    survey: async (id) => {
      const body = await get(`/v1/sessions/${encodeURIComponent(id)}/survey`);

      return body.survey;
    },
    signals: async (id, viewport) => {
      const body = await post(
        `/v1/sessions/${encodeURIComponent(id)}/signals`,
        viewport ? { viewport } : {},
      );

      return body.signals;
    },
    events: async (id, query = {}) => {
      const params = new URLSearchParams();

      if (query.type) {
        params.set("type", query.type);
      }

      if (query.trace) {
        params.set("trace", query.trace);
      }

      if (query.limit !== undefined) {
        params.set("limit", String(query.limit));
      }

      const suffix = params.size > 0 ? `?${params.toString()}` : "";

      const body = await get(
        `/v1/sessions/${encodeURIComponent(id)}/events${suffix}`,
      );

      return body.events;
    },
    trace: async (id, traceId) => {
      const body = await get(
        `/v1/sessions/${encodeURIComponent(id)}/traces/${encodeURIComponent(traceId)}`,
      );

      return body.spans;
    },
    command: async (id, command) => {
      const body = await post(
        `/v1/sessions/${encodeURIComponent(id)}/commands`,
        { command },
      );

      return body;
    },
    scenario: async (id, scenario) =>
      post(`/v1/sessions/${encodeURIComponent(id)}/scenario`, scenario),
    artifact: async (id) => {
      const response = await fetch(
        `${base}/v1/artifacts/${encodeURIComponent(id)}`,
      );

      if (!response.ok) {
        throw new CliError("artifact_missing", `No artifact ${id}`);
      }

      return new Uint8Array(await response.arrayBuffer());
    },
  };

  return client;
}
