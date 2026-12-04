export interface CapabilitySignal {
  id: string;
  title: string;
  severity: string;
  requires: "page" | "runtime";
}

export interface CapabilityManifest {
  app: { name: string; version: string };
  protocol: string;
  sessions: number;
  channels: { cdp: true; runtime: "optional" };
  signals: CapabilitySignal[];
  limits: {
    contextBytes: { default: number; max: number };
    outlineElements: number;
    performSteps: number;
    visualTargets: number;
    scenarioSteps: number;
  };
}
