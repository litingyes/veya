import {
  type ContextDocument,
  type EventEnvelope,
  type Session,
  type Signal,
  type Snapshot,
} from "@veya/protocol";

export interface ContextCompileInput {
  session: Session;
  snapshot: Snapshot;
  events: EventEnvelope[];
  signals: Signal[];
  cursor: string;
  since?: string;
  base?: { seq: number; snapshot: Snapshot } | null;
  probe?: { width: number; height: number };
  now: number;
  maxBytes?: number;
}

export type Baseline = Extract<ContextDocument, { baseline: true }>;

export type Diff = Extract<ContextDocument, { baseline: false }>;

export type Omitted = Baseline["omitted"];

export type NextHint = Baseline["next"][number];

export interface Selection {
  signals: Set<number>;
  outline: Set<number>;
  components: Set<string>;
  added: Set<string>;
  changed: Set<string>;
  removed: Set<string>;
  state: Set<string>;
  stateChanges: Set<string>;
  events: Set<number>;
  errors: Set<number>;
  failed: Set<number>;
  slow: Set<number>;
  performance: boolean;
}
