import {
  PROTOCOL_VERSION,
  type ActionResult,
  type EventEnvelope,
  type Expectation,
  type JsonObject,
  type Session,
} from "@veya/protocol";
import { compileContext } from "@veya/context";
import { evaluateSignals } from "@veya/signals";
import { executeCommand } from "./command/command.ts";
import { evaluateExpectation } from "./command/expect.ts";
import { type HubOptions } from "./config.ts";
import { createStore } from "./evidence/store.ts";
import { filterEvents, scopedEvents } from "./events/query.ts";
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

  const waitForExpectation = (
    record: SessionRecord,
    scope: { traceId: string; fromIndex: number },
    expect: Expectation,
    timeoutMs: number,
  ) =>
    new Promise<{ events: EventEnvelope[]; missing: string[] }>((resolve) => {
      let unsubscribe: (() => void) | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let done = false;

      const finish = () => {
        if (done) {
          return;
        }

        done = true;

        if (timer) {
          clearTimeout(timer);
        }

        unsubscribe?.();

        const events = scopedEvents(record, scope);

        const { missing } = evaluateExpectation({
          events,
          state: record.snapshot?.state ?? {},
          expect,
        });

        resolve({ events, missing });
      };

      const check = () => {
        const { missing } = evaluateExpectation({
          events: scopedEvents(record, scope),
          state: record.snapshot?.state ?? {},
          expect,
        });

        if (missing.length === 0) {
          finish();
        }
      };

      timer = setTimeout(finish, timeoutMs);

      unsubscribe = onUpdate(check);

      check();
    });

  const visual = createVisualService({
    record: (id) => registry.get(id),
    hostFor: hostOf,
    store,
    nextArtifact: () => {
      artifactSeq += 1;

      return `shot_${artifactSeq}`;
    },
    now,
    notify,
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
          artifactSeq += 1;

          const artifactId = `shot_${artifactSeq}`;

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
    command: async (id, command) => {
      const record = registry.get(id);

      if (!record) {
        throw new Error(`No session ${id}`);
      }

      const host = hostOf(record.session);

      if (
        command.kind === "perform" &&
        !record.session.channel.status.runtime &&
        command.steps?.some(
          (step) =>
            step.kind === "expect" &&
            Object.keys(step.expect.state ?? {}).length > 0,
        )
      ) {
        return {
          ok: false,
          action: command,
          observed: [],
          stateChanges: [],
          error: {
            code: "unsupported_without_runtime",
            message:
              "State expectations need the Veya runtime; this page has black-box evidence only.",
          },
        };
      }

      const result: ActionResult = await executeCommand({
        command,
        mark: () => record.events.length,
        click: async (target) => {
          const channel = channels.get(id);

          const fromRuntime = channel ? await channel.click(target) : null;

          if (fromRuntime) {
            return fromRuntime;
          }

          const selectorLike =
            target.startsWith("[") ||
            target.startsWith("#") ||
            target.startsWith(".") ||
            target.startsWith("*") ||
            /[\s>+~:=]/u.test(target);

          const selectors = selectorLike
            ? [target]
            : [`[data-veya-id="${target.replace(/"/gu, '\\"')}"]`, target];

          if (!host) {
            return null;
          }

          const clickFirst = (index: number): Promise<string | null> => {
            const selector = selectors[index];

            if (!selector) {
              return Promise.resolve(null);
            }

            return host
              .click(selector)
              .then((traceId) =>
                traceId !== null ? traceId : clickFirst(index + 1),
              );
          };

          return clickFirst(0);
        },
        capture: async () => {
          if (!host) {
            throw new Error("This hub has no window to capture");
          }

          artifactSeq += 1;

          const artifactId = `shot_${artifactSeq}`;

          await store.writeArtifact(artifactId, await host.screenshot());

          return artifactId;
        },
        wait: (scope, expect, timeoutMs) =>
          waitForExpectation(record, scope, expect, timeoutMs),
        ...(host
          ? {
              navigate: (url: string) => host.navigate(url),
              resize: (width: number, height: number) =>
                host.resize(width, height),
            }
          : {}),
      });

      return result;
    },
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
