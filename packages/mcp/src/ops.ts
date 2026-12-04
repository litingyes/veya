import {
  type ActionResult,
  type ContextDocument,
  type EventEnvelope,
  type JsonValue,
  type PerformStep,
  type ScenarioReport,
  type ScenarioStep,
  type Signal,
  type Snapshot,
  type VisualReport,
  type VisualRequest,
} from "@veya/protocol";
import { type SessionSummary } from "@veya/hub";
import { type CapabilityResponse } from "./manifest.ts";
import { type SurveyDocument } from "@veya/protocol/survey";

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
  steps: PerformStep[];
  timeoutMs?: number;
}

export interface ScenarioInput extends SessionTarget {
  name: string;
  description?: string;
  timeoutMs?: number;
  steps: ScenarioStep[];
}

export interface NavigateInput extends SessionTarget {
  url: string;
}

export interface VisualInput extends SessionTarget {
  reference: string;
  targets: VisualRequest["targets"];
  viewport?: { width: number; height: number };
  waitFor?: string;
  timeoutMs?: number;
  tolerancePx?: number;
}

export interface VeyaOperations {
  sessions(): Promise<SessionSummary[]>;
  capabilities(): Promise<CapabilityResponse>;
  survey(input: SessionTarget): Promise<SurveyDocument | null>;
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
  scenario(input: ScenarioInput): Promise<ScenarioReport>;
  navigate(input: NavigateInput): Promise<ActionResult>;
  visual(input: VisualInput): Promise<VisualReport>;
}
