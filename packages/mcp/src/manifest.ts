import { type CapabilityManifest } from "@veya/protocol/capabilities";

export interface ToolManifestEntry {
  name: string;
  title: string;
  requires: "page" | "runtime" | "none";
}

export interface CapabilityResponse extends CapabilityManifest {
  hubUrl: string;
  mcpUrl: string;
  tools: ToolManifestEntry[];
}

export const TOOL_MANIFEST: ToolManifestEntry[] = [
  { name: "veya_sessions", title: "List sessions", requires: "none" },
  { name: "veya_capabilities", title: "Describe Veya", requires: "none" },
  { name: "veya_survey", title: "Map the page", requires: "page" },
  { name: "veya_context", title: "Read the brief", requires: "page" },
  { name: "veya_inspect", title: "Inspect the page", requires: "page" },
  { name: "veya_state", title: "Read business state", requires: "runtime" },
  { name: "veya_events", title: "Read events", requires: "page" },
  { name: "veya_trace", title: "Read a trace", requires: "page" },
  { name: "veya_signals", title: "Run signals", requires: "page" },
  { name: "veya_visual", title: "Compare reference", requires: "page" },
  { name: "veya_screenshot", title: "Capture the page", requires: "page" },
  { name: "veya_perform", title: "Perform a flow", requires: "page" },
  { name: "veya_scenario", title: "Run a scenario", requires: "page" },
  { name: "veya_navigate", title: "Navigate", requires: "page" },
];
