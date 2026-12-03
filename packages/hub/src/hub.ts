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
import { createServers } from "./http/server.ts";
import { openStream } from "./http/stream.ts";
import { createHistory } from "./context/history.ts";
import { createRuntimeChannel } from "./session/channel.ts";
import { createRegistry } from "./session/registry.ts";
import {
  degradedSnapshot,
  type RuntimeLink,
  type SessionRecord,
} from "./session/session.ts";
import {
  type EventQuery,
  type HubServices,
  type SessionSummary,
} from "./services.ts";
import path from "node:path";

function summary(record: SessionRecord) {
  const value: SessionSummary = {
    id: record.session.id,
    url: record.session.url,
    route: record.session.route,
    mode: record.session.mode,
    startedAt: record.session.startedAt,
    events: record.events.length,
    runtime: record.session.channel.status.runtime,
    cdp: record.session.channel.status.cdp,
    replacedBy: record.replacedBy,
  };

  return value;
}

function filterEvents(events: EventEnvelope[], query: EventQuery) {
  const since = query.since;
  let selected = events;

  if (since !== undefined) {
    selected = selected.filter((event) => event.seq > since);
  }

  if (query.type) {
    selected = selected.filter((event) => event.type === query.type);
  }

  if (query.trace) {
    selected = selected.filter((event) => event.traceId === query.trace);
  }

  if (query.limit !== undefined && selected.length > query.limit) {
    selected = selected.slice(selected.length - query.limit);
  }

  return selected;
}

function scopedEvents(
  record: SessionRecord,
  scope: { traceId: string; fromIndex: number },
) {
  return record.events
    .slice(scope.fromIndex)
    .filter((event) => scope.traceId === "" || event.traceId === scope.traceId);
}

export function createHub(options: HubOptions = {}) {
  const now = options.now ?? (() => Date.now());
  const registry = createRegistry();

  const hostOf = (session: Session) =>
    options.hostFor?.(session) ?? options.host;

  const store = createStore({
    root: path.resolve(options.dataDir ?? ".veya"),
  });

  const listeners = new Set<() => void>();
  const channels = new Map<string, ReturnType<typeof createRuntimeChannel>>();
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

  const services: HubServices = {
    health: () => ({
      ok: true,
      protocolVersion: PROTOCOL_VERSION,
      sessions: registry.list().length,
    }),
    sessions: () => registry.list().map((record) => summary(record)),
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
      });
    },
    command: async (id, command) => {
      const record = registry.get(id);

      if (!record) {
        throw new Error(`No session ${id}`);
      }

      const host = hostOf(record.session);

      const result: ActionResult = await executeCommand({
        command,
        mark: () => record.events.length,
        click: async (target) => {
          const channel = channels.get(id);

          const fromRuntime = channel ? await channel.click(target) : null;

          if (fromRuntime) {
            return fromRuntime;
          }

          const selector = target.startsWith("[")
            ? target
            : `[data-veya-id="${target}"]`;

          const clicked = host ? await host.click(selector) : false;

          return clicked ? "" : null;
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

  const attachRuntime = (socket: RuntimeLink) => {
    const channel = createRuntimeChannel(socket, {
      onHello: (record) => {
        const previous = registry.forUrl(
          record.session.url,
          record.session.mode,
        );

        registry.add(record);

        channels.set(record.session.id, channel);

        histories.set(
          record.session.id,
          createHistory({
            sessionId: record.session.id,
            ...(options.contextHistory !== undefined
              ? { limit: options.contextHistory }
              : {}),
          }),
        );

        for (const old of previous) {
          old.replacedBy = record.session.id;

          const event = hubEvent(record, "session.replaced", {
            previousSessionId: old.session.id,
          });

          record.events.push(event);

          void store.append(record.session.id, event);
        }

        record.socket?.send({
          op: "welcome",
          sessionId: record.session.id,
        });

        options.logger?.(`runtime attached: ${record.session.id}`);

        notify();
      },
      onEvent: (record, event) => {
        void store.append(record.session.id, event);

        notify();
      },
      onSnapshot: (record, snapshot) => {
        const history =
          histories.get(record.session.id) ??
          createHistory({
            sessionId: record.session.id,
            ...(options.contextHistory !== undefined
              ? { limit: options.contextHistory }
              : {}),
          });

        histories.set(record.session.id, history);

        history.add(snapshot, record.events.at(-1)?.seq ?? -1);

        void store.saveSnapshot(record.session.id, snapshot);

        notify();
      },
      onClose: (record) => {
        options.logger?.(`runtime detached: ${record.session.id}`);

        notify();
      },
    });

    return channel.handle;
  };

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
