import {
  type ContextDocument,
  type EventEnvelope,
  type Snapshot,
  type VisualReport,
} from "@veya/protocol";
import { type SessionSummary } from "./panels.tsx";

export const hubUrl = "http://127.0.0.1:7317";

export interface SessionsPayload {
  sessions: SessionSummary[];
}

export interface DetailPayload {
  snapshot: Snapshot | null;
  visual: VisualReport | null;
}

export interface EventsPayload {
  events: EventEnvelope[];
}

export interface ContextPayload {
  context: ContextDocument | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function listOf<T>(value: unknown, key: string) {
  const items = isRecord(value) ? value[key] : null;

  const payload: T[] = Array.isArray(items)
    ? JSON.parse(JSON.stringify(items))
    : [];

  return payload;
}

async function read(path: string, init?: RequestInit) {
  try {
    const response = await fetch(`${hubUrl}${path}`, init);

    return response.ok ? ((await response.json()) as unknown) : null;
  } catch {
    return null;
  }
}

export async function getSessions() {
  const data = await read("/v1/sessions");

  const payload: SessionsPayload = {
    sessions: listOf<SessionSummary>(data, "sessions"),
  };

  return payload;
}

export async function getDetail(id: string) {
  const data = await read(`/v1/sessions/${id}`);

  const raw = isRecord(data) ? data.snapshot : null;

  const snapshot: Snapshot | null = isRecord(raw)
    ? JSON.parse(JSON.stringify(raw))
    : null;

  const rawVisual = isRecord(data) ? data.visual : null;

  const visual: VisualReport | null = isRecord(rawVisual)
    ? JSON.parse(JSON.stringify(rawVisual))
    : null;

  const payload: DetailPayload = { snapshot, visual };

  return payload;
}

export async function getEvents(id: string) {
  const data = await read(`/v1/sessions/${id}/events?limit=100`);

  const payload: EventsPayload = {
    events: listOf<EventEnvelope>(data, "events"),
  };

  return payload;
}

export async function getContext(id: string) {
  const data = await read(`/v1/sessions/${id}/context`);

  const raw = isRecord(data) ? data.context : null;

  const context: ContextDocument | null = isRecord(raw)
    ? JSON.parse(JSON.stringify(raw))
    : null;

  const payload: ContextPayload = { context };

  return payload;
}
