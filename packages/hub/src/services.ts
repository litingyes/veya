import {
  type ActionResult,
  type Command,
  type ContextDocument,
  type Diagnostics,
  type EventEnvelope,
  type EventType,
  type JsonObject,
  type OutlineNode,
  type Session,
  type Signal,
  type Scenario,
  type ScenarioReport,
  type Viewport,
  type VisualReport,
  type VisualRequest,
} from "@veya/protocol";
import { type ServerResponse } from "node:http";
import { type CapabilityManifest } from "@veya/protocol/capabilities";
import { type SurveyDocument } from "@veya/protocol/survey";
import { type SessionRecord } from "./session/session.ts";

export interface SessionSummary {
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

export interface PageAttachInput {
  id: string;
  mode: Session["mode"];
  url: string;
  route?: string;
  title?: string;
  viewport?: Viewport;
}

export interface PageUpdate {
  url?: string;
  route?: string;
  title?: string;
  viewport?: Viewport;
  outline?: OutlineNode[];
  diagnostics?: Diagnostics;
  reason?: string;
}

export interface PageEventInput {
  type: EventType;
  payload: JsonObject;
  traceId?: string;
  t?: number;
}

export interface EventQuery {
  since?: number;
  type?: string;
  trace?: string;
  limit?: number;
}

export interface HubServices {
  health(): { ok: true; protocolVersion: string; sessions: number };
  sessions(): SessionSummary[];
  capabilities(): CapabilityManifest;
  survey(id: string): SurveyDocument | null;
  attachPage(input: PageAttachInput): void;
  updatePage(id: string, patch: PageUpdate): void;
  pageEvent(id: string, input: PageEventInput): void;
  record(id: string): SessionRecord | null;
  events(id: string, query: EventQuery): EventEnvelope[];
  context(
    id: string,
    options?: { since?: string; maxBytes?: number },
  ): ContextDocument | null;
  signals(
    id: string,
    probe?: { width: number; height: number },
  ): Promise<Signal[]>;
  command(id: string, command: Command): Promise<ActionResult>;
  scenario(id: string, scenario: Scenario): Promise<ScenarioReport>;
  visual(id: string, request: VisualRequest): Promise<VisualReport>;
  artifact(id: string): string;
  stream(id: string, res: ServerResponse): void;
}
