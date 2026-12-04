import {
  type ComponentNode,
  scenarioSchema,
  visualRequestSchema,
} from "@veya/protocol";
import { readState, type HubServices } from "@veya/hub";
import { TOOL_MANIFEST } from "./manifest.ts";
import { type SessionTarget, type VeyaOperations } from "./ops.ts";

function activeSession(services: HubServices, wanted?: string) {
  if (wanted) {
    return wanted;
  }

  const active = services
    .sessions()
    .filter((session) => session.replacedBy === null);

  const newest = (sessions: typeof active) =>
    sessions.toSorted((left, right) => left.startedAt - right.startedAt).at(-1);

  const agent = newest(active.filter((session) => session.mode === "agent"));

  return (agent ?? newest(active))?.id;
}

function requiredSession(services: HubServices, wanted?: string) {
  const id = activeSession(services, wanted);

  if (!id) {
    throw new Error("No Veya session is connected. Open the app window first.");
  }

  if (!services.record(id)) {
    throw new Error(`No Veya session ${id}`);
  }

  return id;
}

function trim(nodes: ComponentNode[], depth: number): ComponentNode[] {
  return nodes.map((node) => {
    if (depth <= 1) {
      const { children, ...rest } = node;

      return { ...rest, children: undefined, ...(children ? {} : {}) };
    }

    return {
      ...node,
      children: node.children ? trim(node.children, depth - 1) : undefined,
    };
  });
}

export function createHubOperations(options: {
  services: HubServices;
  baseUrl: string;
}) {
  const { services, baseUrl } = options;

  const operations: VeyaOperations = {
    sessions: async () => services.sessions(),
    capabilities: async () => ({
      ...services.capabilities(),
      hubUrl: baseUrl,
      mcpUrl: `${baseUrl}/mcp`,
      tools: TOOL_MANIFEST,
    }),
    survey: async (input) =>
      services.survey(requiredSession(services, input.sessionId)),
    inspect: async (input) => {
      const id = requiredSession(services, input.sessionId);
      const record = services.record(id);

      if (!record?.snapshot) {
        return null;
      }

      return input.depth
        ? {
            ...record.snapshot,
            components: trim(record.snapshot.components, input.depth),
          }
        : record.snapshot;
    },
    state: async (input: SessionTarget & { path?: string }) => {
      const id = requiredSession(services, input.sessionId);
      const state = services.record(id)?.snapshot?.state ?? {};

      return input.path ? readState(state, input.path) : state;
    },
    events: async (input) =>
      services.events(requiredSession(services, input.sessionId), {
        ...(input.since !== undefined ? { since: input.since } : {}),
        ...(input.type ? { type: input.type } : {}),
        ...(input.trace ? { trace: input.trace } : {}),
        limit: input.limit ?? 200,
      }),
    trace: async (input) =>
      services.events(requiredSession(services, input.sessionId), {
        trace: input.traceId,
        limit: 1_000,
      }),
    context: async (input) =>
      services.context(requiredSession(services, input.sessionId), {
        ...(input.since ? { since: input.since } : {}),
        ...(input.maxBytes !== undefined ? { maxBytes: input.maxBytes } : {}),
      }),
    signals: async (input) =>
      services.signals(
        requiredSession(services, input.sessionId),
        input.viewport,
      ),
    screenshot: async (input) => {
      const result = await services.command(
        requiredSession(services, input.sessionId),
        { kind: "screenshot" },
      );

      const artifactId = result.evidence?.screenshotArtifactId ?? "";

      return { artifactId, url: `${baseUrl}/v1/artifacts/${artifactId}` };
    },
    perform: async (input) =>
      services.command(requiredSession(services, input.sessionId), {
        kind: "perform",
        steps: input.steps,
        ...(input.timeoutMs ? { timeoutMs: input.timeoutMs } : {}),
      }),
    scenario: async (input) =>
      services.scenario(
        requiredSession(services, input.sessionId),
        scenarioSchema.parse({
          name: input.name,
          ...(input.description ? { description: input.description } : {}),
          ...(input.timeoutMs !== undefined
            ? { timeoutMs: input.timeoutMs }
            : {}),
          steps: input.steps,
        }),
      ),
    navigate: async (input) =>
      services.command(requiredSession(services, input.sessionId), {
        kind: "navigate",
        value: input.url,
      }),
    visual: async (input) =>
      services.visual(
        requiredSession(services, input.sessionId),
        visualRequestSchema.parse({
          reference: input.reference,
          targets: input.targets,
          ...(input.viewport ? { viewport: input.viewport } : {}),
          ...(input.waitFor ? { waitFor: input.waitFor } : {}),
          ...(input.timeoutMs !== undefined
            ? { timeoutMs: input.timeoutMs }
            : {}),
          ...(input.tolerancePx !== undefined
            ? { tolerancePx: input.tolerancePx }
            : {}),
        }),
      ),
  };

  return operations;
}
