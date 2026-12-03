import {
  type EventEnvelope,
  type JsonObject,
  type Session,
  type Snapshot,
} from "@veya/protocol";
import { type ContextHistory } from "../context/history.ts";
import { type EvidenceStore } from "../evidence/store.ts";
import {
  type PageAttachInput,
  type PageEventInput,
  type PageUpdate,
} from "../services.ts";
import { type SessionRegistry } from "./registry.ts";
import {
  createSession,
  degradedSnapshot,
  type SessionRecord,
} from "./session.ts";
import { routeOf } from "./summary.ts";

export interface PageServiceOptions {
  registry: SessionRegistry;
  history(id: string): ContextHistory;
  store: EvidenceStore;
  now(): number;
  notify(): void;
  event(
    record: SessionRecord,
    type: EventEnvelope["type"],
    payload: JsonObject,
  ): EventEnvelope;
  logger?(message: string): void;
}

export function createPageService(options: PageServiceOptions) {
  const updatePage = (id: string, patch: PageUpdate) => {
    const record = options.registry.get(id);

    if (!record) {
      return;
    }

    const session: Session = {
      ...record.session,
      ...(patch.url ? { url: patch.url } : {}),
      ...(patch.route ? { route: patch.route } : {}),
      ...(patch.title ? { title: patch.title } : {}),
      ...(patch.viewport ? { viewport: patch.viewport } : {}),
    };

    if (patch.reason) {
      session.channel = { ...session.channel, reason: patch.reason };
    }

    record.session = session;

    const previous = record.snapshot ?? degradedSnapshot(session);

    const snapshot: Snapshot = {
      ...previous,
      capturedAt: options.now(),
      url: session.url,
      route: session.route,
      viewport: session.viewport,
      channel: session.channel.status,
      ...(patch.outline ? { outline: patch.outline } : {}),
      ...(patch.diagnostics ? { diagnostics: patch.diagnostics } : {}),
    };

    record.snapshot = snapshot;

    options.history(id).add(snapshot, record.events.at(-1)?.seq ?? -1);

    void options.store.saveSnapshot(id, snapshot);

    options.notify();
  };

  const attachPage = (input: PageAttachInput) => {
    if (options.registry.get(input.id)) {
      updatePage(input.id, {
        ...(input.url ? { url: input.url } : {}),
        ...(input.route ? { route: input.route } : {}),
        ...(input.title ? { title: input.title } : {}),
        ...(input.viewport ? { viewport: input.viewport } : {}),
      });

      return;
    }

    const session: Session = {
      id: input.id,
      url: input.url,
      route: input.route ?? routeOf(input.url),
      mode: input.mode,
      origin: "host",
      channel: {
        status: { runtime: false, cdp: true },
        reason: "No Veya runtime in this page; evidence is DOM and CDP only.",
      },
      viewport: input.viewport ?? {
        width: 1_440,
        height: 900,
        dpr: 1,
      },
      startedAt: options.now(),
      ...(input.title ? { title: input.title } : {}),
    };

    const record = createSession({ session, socket: null });

    record.snapshot = degradedSnapshot(session);

    options.registry.add(record);

    options.history(session.id).add(record.snapshot, -1);

    const hello = options.event(record, "session.hello", {
      route: session.route,
      viewport: session.viewport,
      channel: session.channel.status,
      origin: "host",
    });

    record.events.push(hello);

    void options.store.append(session.id, hello);

    void options.store.saveSnapshot(session.id, record.snapshot);

    options.logger?.(`page attached: ${session.id}`);

    options.notify();
  };

  const pageEvent = (id: string, input: PageEventInput) => {
    const record = options.registry.get(id);

    if (!record) {
      return;
    }

    const at = input.t ?? options.now();

    const event: EventEnvelope = {
      id: `page_${record.events.length}_${at}`,
      seq: record.events.length,
      sessionId: id,
      traceId: input.traceId ?? id,
      spanId: `page_${record.events.length}_${at}`,
      t: at,
      source: "browser",
      type: input.type,
      payload: input.payload,
    };

    record.events.push(event);

    void options.store.append(id, event);

    options.notify();
  };

  return { attachPage, updatePage, pageEvent };
}
