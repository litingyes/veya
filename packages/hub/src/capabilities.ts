import { type CapabilityManifest } from "@veya/protocol/capabilities";
import {
  CONTEXT_BUDGET,
  OUTLINE_LIMITS,
  PERFORM_LIMITS,
  PROTOCOL_VERSION,
  SCENARIO_LIMITS,
  SIGNAL_RULES,
  VISUAL_LIMITS,
} from "@veya/protocol";

const runtimeRules = new Set(["R004", "R008"]);

export function buildCapabilities(input: {
  version: string;
  sessions: number;
}) {
  const manifest: CapabilityManifest = {
    app: { name: "Veya", version: input.version },
    protocol: PROTOCOL_VERSION,
    sessions: input.sessions,
    channels: { cdp: true, runtime: "optional" },
    signals: Object.entries(SIGNAL_RULES).map(([id, rule]) => ({
      id,
      title: rule.title,
      severity: rule.severity,
      requires: runtimeRules.has(id) ? "runtime" : "page",
    })),
    limits: {
      contextBytes: {
        default: CONTEXT_BUDGET.default,
        max: CONTEXT_BUDGET.max,
      },
      outlineElements: OUTLINE_LIMITS.defaultElements,
      performSteps: PERFORM_LIMITS.maxSteps,
      visualTargets: VISUAL_LIMITS.maxTargets,
      scenarioSteps: SCENARIO_LIMITS.maxSteps,
    },
  };

  return manifest;
}
