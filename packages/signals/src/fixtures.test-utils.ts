import { type EventEnvelope, type Snapshot } from "@veya/protocol";

export function makeSnapshot(overrides: Partial<Snapshot> = {}) {
  const snapshot: Snapshot = {
    protocolVersion: "0.1",
    sessionId: "ses_test",
    capturedAt: 1_000,
    url: "http://127.0.0.1:5173/",
    route: "/",
    viewport: { width: 1440, height: 900, dpr: 1 },
    components: [],
    state: {},
    diagnostics: {
      errors: [],
      consoleErrors: 0,
      failedRequests: [],
      slowRequests: [],
      pendingRequests: 0,
    },
    channel: { runtime: true, cdp: true },
    ...overrides,
  };

  return snapshot;
}

export function makeEvent(
  type: EventEnvelope["type"],
  payload: EventEnvelope["payload"] = {},
) {
  const event: EventEnvelope = {
    id: `evt_${type}`,
    seq: 0,
    sessionId: "ses_test",
    traceId: "trc_test",
    spanId: "spn_test",
    t: 1_000,
    source: "runtime",
    type,
    payload,
  };

  return event;
}
