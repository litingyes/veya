import {
  type ActionResult,
  type ContextDocument,
  type EventEnvelope,
  type JsonObject,
  type JsonValue,
  type Signal,
  type Snapshot,
} from "@veya/protocol";
import { type SessionSummary } from "@veya/hub";

export interface SessionTarget {
  sessionId?: string;
}

export interface InspectInput extends SessionTarget {
  depth?: number;
}

export interface StateInput extends SessionTarget {
  path?: string;
}

export interface EventsInput extends SessionTarget {
  since?: number;
  type?: string;
  trace?: string;
  limit?: number;
}

export interface TraceInput extends SessionTarget {
  traceId: string;
}

export interface ContextInput extends SessionTarget {
  since?: string;
  maxBytes?: number;
}

export interface SignalsInput extends SessionTarget {
  viewport?: { width: number; height: number };
}

export interface ScreenshotInput extends SessionTarget {
  fullPage?: boolean;
}

export interface PerformInput extends SessionTarget {
  target: string;
  expect?: { events?: string[]; state?: JsonObject };
  timeoutMs?: number;
}

export interface NavigateInput extends SessionTarget {
  url: string;
}

export interface VeyaOperations {
  sessions(): Promise<SessionSummary[]>;
  inspect(input: InspectInput): Promise<Snapshot | null>;
  state(input: StateInput): Promise<JsonValue>;
  events(input: EventsInput): Promise<EventEnvelope[]>;
  trace(input: TraceInput): Promise<EventEnvelope[]>;
  context(input: ContextInput): Promise<ContextDocument | null>;
  signals(input: SignalsInput): Promise<Signal[]>;
  screenshot(
    input: ScreenshotInput,
  ): Promise<{ artifactId: string; url: string }>;
  perform(input: PerformInput): Promise<ActionResult>;
  navigate(input: NavigateInput): Promise<ActionResult>;
}
