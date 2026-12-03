import {
  type ActionResult,
  type Command,
  type ContextDocument,
  type EventEnvelope,
  type Signal,
  type VisualReport,
  type VisualRequest,
} from "@veya/protocol";
import { type ServerResponse } from "node:http";
import { type SessionRecord } from "./session/session.ts";

export interface SessionSummary {
  id: string;
  url: string;
  route: string;
  mode: string;
  startedAt: number;
  events: number;
  runtime: boolean;
  cdp: boolean;
  replacedBy: string | null;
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
  visual(id: string, request: VisualRequest): Promise<VisualReport>;
  artifact(id: string): string;
  stream(id: string, res: ServerResponse): void;
}
