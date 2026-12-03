import {
  PROTOCOL_VERSION,
  type EventEnvelope,
  type Session,
  type Snapshot,
  type VisualReport,
} from "@veya/protocol";
import { type LayoutProbe } from "@veya/signals";

export interface RuntimeLink {
  send(payload: unknown): void;
  close(): void;
}

export interface SessionRecord {
  session: Session;
  socket: RuntimeLink | null;
  snapshot: Snapshot | null;
  events: EventEnvelope[];
  probes: LayoutProbe | undefined;
  visual: VisualReport | null;
  replacedBy: string | null;
}

export function createSession(input: {
  session: Session;
  socket: RuntimeLink | null;
}) {
  const record: SessionRecord = {
    session: input.session,
    socket: input.socket,
    snapshot: null,
    events: [],
    probes: undefined,
    visual: null,
    replacedBy: null,
  };

  return record;
}

export function degradedSnapshot(session: Session) {
  const snapshot: Snapshot = {
    protocolVersion: PROTOCOL_VERSION,
    sessionId: session.id,
    capturedAt: Date.now(),
    url: session.url,
    route: session.route,
    viewport: session.viewport,
    components: [],
    state: {},
    diagnostics: {
      errors: [],
      consoleErrors: 0,
      failedRequests: [],
      slowRequests: [],
      pendingRequests: 0,
    },
    channel: { runtime: false, cdp: session.channel.status.cdp },
  };

  return snapshot;
}
