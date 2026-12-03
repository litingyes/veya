import { type EventEnvelope, type JsonObject } from "@veya/protocol";
import { type ContextHistory } from "../context/history.ts";
import { type EvidenceStore } from "../evidence/store.ts";
import { createRuntimeChannel } from "./channel.ts";
import { type SessionRegistry } from "./registry.ts";
import { type RuntimeLink, type SessionRecord } from "./session.ts";

export interface RuntimeAttachOptions {
  registry: SessionRegistry;
  channels: Map<string, ReturnType<typeof createRuntimeChannel>>;
  history(id: string): ContextHistory;
  store: EvidenceStore;
  notify(): void;
  event(
    record: SessionRecord,
    type: EventEnvelope["type"],
    payload: JsonObject,
  ): EventEnvelope;
  logger?(message: string): void;
}

export function createRuntimeAttach(options: RuntimeAttachOptions) {
  return (socket: RuntimeLink) => {
    const channel = createRuntimeChannel(socket, {
      onHello: (record) => {
        const existing = options.registry.get(record.session.id);

        if (existing) {
          const cdp = existing.session.channel.status.cdp;

          existing.socket = record.socket;

          existing.session = {
            ...record.session,
            id: existing.session.id,
            origin: existing.session.origin ?? "host",
            startedAt: existing.session.startedAt,
            channel: { status: { runtime: true, cdp } },
          };

          if (existing.snapshot) {
            existing.snapshot = {
              ...existing.snapshot,
              channel: { runtime: true, cdp },
            };
          }

          options.channels.set(existing.session.id, channel);

          options.history(existing.session.id);

          existing.socket?.send({
            op: "welcome",
            sessionId: existing.session.id,
          });

          options.logger?.(`runtime attached: ${existing.session.id}`);

          options.notify();

          return existing;
        }

        record.session.origin = "runtime";

        const previous = options.registry.forUrl(
          record.session.url,
          record.session.mode,
        );

        options.registry.add(record);

        options.channels.set(record.session.id, channel);

        options.history(record.session.id);

        for (const old of previous) {
          old.replacedBy = record.session.id;

          const event = options.event(record, "session.replaced", {
            previousSessionId: old.session.id,
          });

          record.events.push(event);

          void options.store.append(record.session.id, event);
        }

        record.socket?.send({
          op: "welcome",
          sessionId: record.session.id,
        });

        options.logger?.(`runtime attached: ${record.session.id}`);

        options.notify();

        return record;
      },
      onEvent: (record, event) => {
        void options.store.append(record.session.id, event);

        options.notify();
      },
      onSnapshot: (record, snapshot) => {
        if (record.session.channel.status.cdp && !snapshot.channel.cdp) {
          snapshot = {
            ...snapshot,
            channel: { runtime: true, cdp: true },
          };
        }

        options
          .history(record.session.id)
          .add(snapshot, record.events.at(-1)?.seq ?? -1);

        void options.store.saveSnapshot(record.session.id, snapshot);

        options.notify();
      },
      onClose: (record) => {
        options.logger?.(`runtime detached: ${record.session.id}`);

        options.notify();
      },
    });

    return channel.handle;
  };
}
