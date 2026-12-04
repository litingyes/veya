import {
  PROTOCOL_VERSION,
  type EventEnvelope,
  type JsonObject,
  type Session,
} from "@veya/protocol";
import { compileContext } from "@veya/context";
import { evaluateSignals } from "@veya/signals";
import { createCommandRunner } from "./command/runner.ts";
import { type HubOptions } from "./config.ts";
import { createStore } from "./evidence/store.ts";
import { filterEvents } from "./events/query.ts";
import { createServers } from "./http/server.ts";
import { openStream } from "./http/stream.ts";
import { createHistory } from "./context/history.ts";
import { type RuntimeChannel } from "./session/channel.ts";
import { createRegistry } from "./session/registry.ts";
import { summary } from "./session/summary.ts";
import { createPageService } from "./session/page.ts";
import { createRuntimeAttach } from "./session/attach.ts";
import { degradedSnapshot, type SessionRecord } from "./session/session.ts";
import { type HubServices } from "./services.ts";
import { buildCapabilities } from "./capabilities.ts";
import { buildSurvey } from "./survey.ts";
import { createVisualService } from "./visual/service.ts";
import { createScenarioService } from "./scenario/service.ts";
import path from "node:path";

export function createHub(options: HubOptions = {}) {
  const now = options.now ?? (() => Date.now());
  const registry = createRegistry();

  const hostOf = (session: Session) =>
    options.hostFor?.(session) ?? options.host;

  const store = createStore({
    root: path.resolve(options.dataDir ?? ".veya"),
  });

  const listeners = new Set<() => void>();
  const channels = new Map<string, RuntimeChannel>();
  const histories = new Map<string, ReturnType<typeof createHistory>>();
  let eventSeq = 0;
  let artifactSeq = 0;

  const notify = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const onUpdate = (listener: () => void) => {
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  };

  const hubEvent = (
    record: SessionRecord,
    type: EventEnvelope["type"],
    payload: JsonObject,
  ) => {
    eventSeq += 1;

    const event: EventEnvelope = {
      id: `hub_${eventSeq}`,
      seq: record.events.length,
      sessionId: record.session.id,
      traceId: record.session.id,
      spanId: `hub_${eventSeq}`,
      t: now(),
      source: "hub",
      type,
      payload,
    };

    return event;
  };

  const nextArtifact = () => {
    artifactSeq += 1;

    return `shot_${artifactSeq}`;
  };

  const runCommand = createCommandRunner({
    registry,
    channels,
    hostFor: hostOf,
    store,
    nextArtifact,
    onUpdate,
  });

  const visual = createVisualService({
    record: (id) => registry.get(id),
    hostFor: hostOf,
    store,
    nextArtifact,
    now,
    notify,
  });

  const scenario = createScenarioService({
    record: (id) => registry.get(id),
    command: runCommand,
    onUpdate,
    now,
  });

  const ensureHistory = (id: string) => {
    const known = histories.get(id);

    if (known) {
      return known;
    }

    const history = createHistory({
      sessionId: id,
      ...(options.contextHistory !== undefined
        ? { limit: options.contextHistory }
        : {}),
    });

    histories.set(id, history);

    return history;
  };

  const pages = createPageService({
    registry,
    history: ensureHistory,
    store,
    now,
    notify,
    event: hubEvent,
    ...(options.logger ? { logger: options.logger } : {}),
  });

  const services: HubServices = {
    health: () => ({
      ok: true,
      protocolVersion: PROTOCOL_VERSION,
      sessions: registry.list().length,
    }),
    sessions: () => registry.list().map((record) => summary(record)),
    capabilities: () =>
      buildCapabilities({
        version: options.version ?? "0.0.0",
        sessions: registry.list().length,
      }),
    survey: (id) => {
      const record = registry.get(id);

      if (!record?.snapshot) {
        return null;
      }

      return buildSurvey({
        sessionId: id,
        snapshot: record.snapshot,
        ...(record.session.title ? { title: record.session.title } : {}),
      });
    },
    attachPage: (input) => pages.attachPage(input),
    updatePage: (id, patch) => pages.updatePage(id, patch),
    pageEvent: (id, input) => pages.pageEvent(id, input),
    record: (id) => registry.get(id),
    events: (id, query) => filterEvents(registry.get(id)?.events ?? [], query),
    context: (id, request) => {
      const record = registry.get(id);

      if (!record) {
        throw new Error(`No session ${id}`);
      }

      const history = histories.get(id);
      const latest = history?.latest() ?? null;

      if (!latest) {
        return null;
      }

      const base = request?.since
        ? (history?.find(request.since) ?? null)
        : null;

      const signals = evaluateSignals({
        snapshot: latest.snapshot,
        events: record.events,
        ...(record.probes ? { probes: record.probes } : {}),
        ...(record.visual ? { visual: record.visual } : {}),
      });

      return compileContext({
        session: record.session,
        snapshot: latest.snapshot,
        events: record.events,
        signals,
        cursor: latest.cursor,
        ...(request?.since ? { since: request.since } : {}),
        base: base ? { seq: base.seq, snapshot: base.snapshot } : null,
        ...(record.probes?.overflow?.viewport
          ? { probe: record.probes.overflow.viewport }
          : {}),
        now: now(),
        ...(request?.maxBytes !== undefined
          ? { maxBytes: request.maxBytes }
          : {}),
      });
    },
    signals: async (id, viewport) => {
      const record = registry.get(id);

      if (!record) {
        throw new Error(`No session ${id}`);
      }

      const host = hostOf(record.session);
      let probes = record.probes;

      if (viewport && host) {
        probes = await host.probe(viewport);

        if (
          probes.overflow &&
          probes.overflow.scrollWidth > probes.overflow.innerWidth + 1
        ) {
          const artifactId = nextArtifact();

          await store.writeArtifact(artifactId, await host.screenshot());

          probes = { ...probes, overflow: { ...probes.overflow, artifactId } };
        }

        record.probes = probes;
      }

      return evaluateSignals({
        snapshot: record.snapshot ?? degradedSnapshot(record.session),
        events: record.events,
        ...(probes ? { probes } : {}),
        ...(record.visual ? { visual: record.visual } : {}),
      });
    },
    command: runCommand,
    scenario,
    visual,
    artifact: (id) => store.artifactPath(id),
    stream: (id, res) => {
      const record = registry.get(id);

      if (!record) {
        res.statusCode = 404;

        res.end();

        return;
      }

      const stream = openStream(res);

      stream.write({ op: "ready", sessionId: id });

      const stop = onUpdate(() => {
        stream.write({ op: "update", events: record.events.slice(-50) });
      });

      res.on("close", () => {
        stop();

        stream.close();
      });
    },
  };

  const attachRuntime = createRuntimeAttach({
    registry,
    channels,
    history: ensureHistory,
    store,
    notify,
    event: hubEvent,
    ...(options.logger ? { logger: options.logger } : {}),
  });

  return { services, attachRuntime };
}

export async function serveHub(
  hub: ReturnType<typeof createHub>,
  options: HubOptions = {},
) {
  const servers = createServers({
    services: hub.services,
    ...(options.fallback ? { fallback: options.fallback } : {}),
    ...(options.allowedOrigins
      ? { allowedOrigins: options.allowedOrigins }
      : {}),
    attachRuntime: hub.attachRuntime,
  });

  const requested = options.port ?? 7317;

  await new Promise<void>((resolve, reject) => {
    servers.httpServer.once("error", reject);

    servers.httpServer.listen(requested, "127.0.0.1", resolve);
  });

  const address = servers.httpServer.address();

  if (!address || typeof address === "string") {
    throw new Error("The hub did not bind a port");
  }

  const url = `http://127.0.0.1:${address.port}`;

  options.logger?.(`hub listening on ${url}`);

  return {
    url,
    port: address.port,
    services: hub.services,
    attachRuntime: hub.attachRuntime,
    close: async () => {
      servers.wsServer.close();

      await new Promise<void>((resolve) => {
        servers.httpServer.close(() => resolve());
      });
    },
  };
}

export async function startHub(options: HubOptions = {}) {
  return serveHub(createHub(options), options);
}
