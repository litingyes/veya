import {
  type EventEnvelope,
  type Session,
  type Signal,
  type Snapshot,
} from "@veya/protocol";
import { type ContextCompileInput } from "./types.ts";

export function makeSession(overrides: Partial<Session> = {}) {
  const session: Session = {
    id: "ses_context",
    url: "http://127.0.0.1:5173/",
    route: "/",
    title: "Workspace",
    mode: "human",
    channel: { status: { runtime: true, cdp: false } },
    viewport: { width: 1_440, height: 900, dpr: 1 },
    startedAt: 1_000,
    ...overrides,
  };

  return session;
}

export function makeSnapshot(overrides: Partial<Snapshot> = {}) {
  const snapshot: Snapshot = {
    protocolVersion: "0.1",
    sessionId: "ses_context",
    capturedAt: 2_000,
    url: "http://127.0.0.1:5173/",
    route: "/",
    viewport: { width: 1_440, height: 900, dpr: 1 },
    components: [],
    state: {},
    diagnostics: {
      errors: [],
      consoleErrors: 0,
      failedRequests: [],
      slowRequests: [],
      pendingRequests: 0,
    },
    channel: { runtime: true, cdp: false },
    ...overrides,
  };

  return snapshot;
}

export function makeSignal(overrides: Partial<Signal> = {}) {
  const signal: Signal = {
    id: "R004-fail-0",
    rule: "R004",
    severity: "high",
    status: "fail",
    title: "Stuck loading",
    summary: "RevenueChart stayed in a loading state after a request failed",
    fixHint:
      "Give the request an error branch so the component leaves its loading state.",
    detectedAt: 2_000,
    evidence: {
      componentId: "dashboard.revenue",
      source: { file: "src/App.tsx", line: 38 },
      requestId: "req_1",
    },
    ...overrides,
  };

  return signal;
}

export function makeEvent(overrides: Partial<EventEnvelope> = {}) {
  const event: EventEnvelope = {
    id: "evt_0",
    seq: 0,
    sessionId: "ses_context",
    traceId: "trc_1",
    spanId: "spn_1",
    t: 2_000,
    source: "runtime",
    type: "state.changed",
    payload: {
      path: "dashboard.projectCount",
      previous: 0,
      current: 1,
    },
    ...overrides,
  };

  return event;
}

export function makeInput(overrides: Partial<ContextCompileInput> = {}) {
  const input: ContextCompileInput = {
    session: makeSession(),
    snapshot: makeSnapshot(),
    events: [],
    signals: [],
    cursor: "ctx_1",
    now: 3_000,
    maxBytes: 8_192,
    ...overrides,
  };

  return input;
}
