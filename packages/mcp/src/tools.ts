import { type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  CONTEXT_BUDGET,
  PERFORM_LIMITS,
  SCENARIO_LIMITS,
  VISUAL_LIMITS,
  performStepsSchema,
  scenarioSchema,
  scenarioStepsSchema,
  visualRequestSchema,
} from "@veya/protocol";
import { type VeyaOperations } from "./ops.ts";

const sessionArg = z
  .string()
  .optional()
  .describe(
    "Session id; defaults to the newest agent session, else the newest session",
  );

function json(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

function jsonCompact(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value),
      },
    ],
  };
}

export function defineVeyaTools(server: McpServer, ops: VeyaOperations) {
  server.registerTool(
    "veya_sessions",
    {
      title: "List Veya sessions",
      description:
        "List the product sessions the environment has observed, newest last.",
      inputSchema: {},
    },
    async () => json(await ops.sessions()),
  );

  server.registerTool(
    "veya_capabilities",
    {
      title: "Describe Veya",
      description:
        "Return what this Veya build can do: protocol, sessions, channels, signal rules with their requirements, limits and the MCP tools. No session is needed.",
      inputSchema: {},
    },
    async () => json(await ops.capabilities()),
  );

  server.registerTool(
    "veya_survey",
    {
      title: "Map the page",
      description:
        "Return a capability map of the current page: landmarks, controls, links, headings and forms with selectors. Works without the runtime; components and state are then absent.",
      inputSchema: {
        sessionId: sessionArg,
      },
    },
    async ({ sessionId }) => json(await ops.survey({ sessionId })),
  );

  server.registerTool(
    "veya_context",
    {
      title: "Read the agent brief",
      description:
        "Return a compact, budgeted brief of the running screen: failing signals with evidence, source-linked components, business state, diagnostics and recent events. Pass the returned cursor as `since` to receive only what changed. Omitted material is counted in `omitted` and suggested in `next`.",
      inputSchema: {
        sessionId: sessionArg,
        since: z
          .string()
          .min(1)
          .max(80)
          .optional()
          .describe("Cursor from a previous veya_context response"),
        maxBytes: z
          .number()
          .int()
          .min(CONTEXT_BUDGET.min)
          .max(CONTEXT_BUDGET.max)
          .optional()
          .describe(`UTF-8 byte budget; defaults to ${CONTEXT_BUDGET.default}`),
      },
    },
    async ({ sessionId, since, maxBytes }) =>
      jsonCompact(await ops.context({ sessionId, since, maxBytes })),
  );

  server.registerTool(
    "veya_inspect",
    {
      title: "Inspect the product",
      description:
        "Return the full semantic snapshot: complete component tree with bounds and props, business state, diagnostics and channel status. Prefer veya_context for the budgeted brief.",
      inputSchema: {
        sessionId: sessionArg,
        depth: z
          .number()
          .int()
          .positive()
          .optional()
          .describe("Component tree depth to return"),
      },
    },
    async ({ sessionId, depth }) =>
      json(await ops.inspect({ sessionId, depth })),
  );

  server.registerTool(
    "veya_state",
    {
      title: "Read business state",
      description:
        "Read the product state map, or one dotted path inside it, as the app reports it.",
      inputSchema: {
        sessionId: sessionArg,
        path: z
          .string()
          .optional()
          .describe("Dotted path, e.g. dashboard.projectCount"),
      },
    },
    async ({ sessionId, path }) => json(await ops.state({ sessionId, path })),
  );

  server.registerTool(
    "veya_events",
    {
      title: "Read the evidence stream",
      description:
        "Return recorded events, newest last. Filter by type, trace, sequence or limit.",
      inputSchema: {
        sessionId: sessionArg,
        since: z.number().int().nonnegative().optional(),
        type: z.string().optional(),
        trace: z.string().optional(),
        limit: z.number().int().positive().max(1_000).optional(),
      },
    },
    async (input) => json(await ops.events(input)),
  );

  server.registerTool(
    "veya_trace",
    {
      title: "Read one causal chain",
      description:
        "Return every event sharing a trace id, in order: interaction, request, state change, component.",
      inputSchema: {
        sessionId: sessionArg,
        traceId: z.string().describe("Trace id to expand"),
      },
    },
    async ({ sessionId, traceId }) =>
      json(await ops.trace({ sessionId, traceId })),
  );

  server.registerTool(
    "veya_signals",
    {
      title: "Run the deterministic checks",
      description:
        "Evaluate rules R001-R009 against the current evidence and return signals with their evidence.",
      inputSchema: {
        sessionId: sessionArg,
        viewport: z
          .object({
            width: z.number().int().positive(),
            height: z.number().int().positive(),
          })
          .optional()
          .describe("Probe the layout at this viewport before evaluating"),
      },
    },
    async ({ sessionId, viewport }) =>
      json(await ops.signals({ sessionId, viewport })),
  );

  server.registerTool(
    "veya_visual",
    {
      title: "Compare with the reference page",
      description:
        "Load a reference page in a hidden window at the same viewport as the live session and compare CSS custom properties, computed styles, element bounds and optional text. Returns source-linked expected/actual differences and live/reference screenshots; it is not a pixel score. A difference also fails R009. The reference window never becomes a session.",
      inputSchema: {
        sessionId: sessionArg,
        reference: visualRequestSchema.shape.reference.describe(
          "Absolute http(s) URL of the reference build",
        ),
        targets: visualRequestSchema.shape.targets.describe(
          `1-${VISUAL_LIMITS.maxTargets} targets: a data-veya-id or CSS selector, optional computed properties and text comparison`,
        ),
        viewport: visualRequestSchema.shape.viewport.describe(
          `Viewport for both windows; defaults to ${VISUAL_LIMITS.defaultViewport.width}x${VISUAL_LIMITS.defaultViewport.height}`,
        ),
        waitFor: visualRequestSchema.shape.waitFor.describe(
          "Optional CSS selector to await in both pages",
        ),
        timeoutMs: visualRequestSchema.shape.timeoutMs.describe(
          `Load and settle budget; defaults to ${VISUAL_LIMITS.defaultTimeoutMs} ms`,
        ),
        tolerancePx: visualRequestSchema.shape.tolerancePx.describe(
          `Geometry tolerance; defaults to ${VISUAL_LIMITS.defaultTolerancePx}px`,
        ),
      },
    },
    async (input) => jsonCompact(await ops.visual(input)),
  );

  server.registerTool(
    "veya_screenshot",
    {
      title: "Capture the product window",
      description:
        "Capture a PNG of the window that owns the session and return its url.",
      inputSchema: {
        sessionId: sessionArg,
        fullPage: z.boolean().optional(),
      },
    },
    async ({ sessionId, fullPage }) =>
      json(await ops.screenshot({ sessionId, fullPage })),
  );

  server.registerTool(
    "veya_perform",
    {
      title: "Perform a verified flow",
      description:
        'Run an ordered list of steps: { kind: "click", target } clicks a semantic id or CSS selector, { kind: "expect", expect: { events?, state? } } waits for the trace of that click and the current state. Start with a click and include at least one expect. The first unmet expectation stops the list and reports its index, the missing checks and the events seen so far. A click that lands is not a behaviour that worked.',
      inputSchema: {
        sessionId: sessionArg,
        steps: performStepsSchema.describe(
          `Ordered steps: a click first, at least one expect, at most ${PERFORM_LIMITS.maxSteps} steps`,
        ),
        timeoutMs: z
          .number()
          .int()
          .positive()
          .max(PERFORM_LIMITS.maxTimeoutMs)
          .optional()
          .describe(
            `Wait budget for each expect step; defaults to ${PERFORM_LIMITS.defaultTimeoutMs} ms`,
          ),
      },
    },
    async ({ sessionId, steps, timeoutMs }) =>
      json(
        await ops.perform({
          sessionId,
          steps,
          ...(timeoutMs ? { timeoutMs } : {}),
        }),
      ),
  );

  server.registerTool(
    "veya_scenario",
    {
      title: "Run a verified scenario",
      description:
        "Run a named scenario of navigate, resize, click-and-expect and screenshot steps. Every click must be verified by an expect step before the next click or capture. The hub compiles the document to the protocol commands navigate, resize, screenshot and perform, stops at the first failure and returns per-step outcomes with scenario indexes, trace ids and screenshot artifact ids. A navigate step waits for the page to report it. The report is not stored; read the trace or artifact for evidence.",
      inputSchema: {
        sessionId: sessionArg,
        name: scenarioSchema.shape.name.describe("Scenario name"),
        description: scenarioSchema.shape.description.describe(
          "What the scenario verifies",
        ),
        timeoutMs: scenarioSchema.shape.timeoutMs.describe(
          `Per-expect and navigation budget; defaults to ${SCENARIO_LIMITS.defaultTimeoutMs} ms`,
        ),
        steps: scenarioStepsSchema.describe(
          `Ordered steps: navigate, resize, click + expect groups, screenshot; at most ${SCENARIO_LIMITS.maxSteps} steps and ${SCENARIO_LIMITS.maxScreenshots} screenshots`,
        ),
      },
    },
    async (input) => jsonCompact(await ops.scenario(input)),
  );

  server.registerTool(
    "veya_navigate",
    {
      title: "Navigate the product window",
      description:
        "Point the window that owns the session at a url under development. The default session is the agent window.",
      inputSchema: {
        sessionId: sessionArg,
        url: z.string().describe("Absolute http url"),
      },
    },
    async ({ sessionId, url }) => json(await ops.navigate({ sessionId, url })),
  );
}
