export const SIGNAL_RULE_IDS = [
  "R001",
  "R002",
  "R003",
  "R004",
  "R005",
  "R006",
  "R007",
  "R008",
  "R009",
] as const;

export const SIGNAL_RULES = {
  R001: {
    title: "Uncaught error",
    severity: "critical",
    fixHint:
      "Catch the failure where it is raised and give the component an error state.",
  },
  R002: {
    title: "Console error",
    severity: "medium",
    fixHint: "Fix the cause of the console error or report it through the UI.",
  },
  R003: {
    title: "Failed request",
    severity: "high",
    fixHint:
      "Handle the failing status in the calling hook and surface a retry path.",
  },
  R004: {
    title: "Stuck loading",
    severity: "high",
    fixHint:
      "Give the request an error branch so the component leaves its loading state.",
  },
  R005: {
    title: "Horizontal overflow",
    severity: "medium",
    fixHint:
      "Let the container shrink or scroll instead of pushing the viewport.",
  },
  R006: {
    title: "Interactive control without a name",
    severity: "medium",
    fixHint: "Give the control an accessible name through text or aria-label.",
  },
  R007: {
    title: "Low text contrast",
    severity: "low",
    fixHint: "Raise the text/background contrast to at least 4.5:1.",
  },
  R008: {
    title: "Component without source mapping",
    severity: "low",
    fixHint:
      "Render the component through the Veya vite plugin so its source is known.",
  },
  R009: {
    title: "Reference design mismatch",
    severity: "medium",
    fixHint:
      "Match the reference design, or update the reference if the change is intended.",
  },
} as const;

export type SignalRuleId = (typeof SIGNAL_RULE_IDS)[number];
