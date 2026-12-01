import { type EventEnvelope, type Snapshot } from "@veya/protocol";

export interface LayoutProbe {
  overflow?: {
    viewport: { width: number; height: number };
    scrollWidth: number;
    innerWidth: number;
    artifactId?: string;
  };
  unnamedControls?: { role: string; name: string }[];
  contrast?: {
    selector: string;
    ratio: number;
    foreground: string;
    background: string;
  }[];
}

export interface SignalInput {
  snapshot: Snapshot;
  events: EventEnvelope[];
  probes?: LayoutProbe;
}
