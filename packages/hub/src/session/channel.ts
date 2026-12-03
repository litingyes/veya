import {
  eventEnvelopeSchema,
  sessionSchema,
  snapshotSchema,
  type EventEnvelope,
  type Snapshot,
} from "@veya/protocol";
import {
  createSession,
  type RuntimeLink,
  type SessionRecord,
} from "./session.ts";

export interface RuntimeHandlers {
  onHello: (record: SessionRecord) => SessionRecord;
  onEvent: (record: SessionRecord, event: EventEnvelope) => void;
  onSnapshot: (record: SessionRecord, snapshot: Snapshot) => void;
  onClose: (record: SessionRecord) => void;
}

function asRecord(value: unknown) {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : null;
}

export function createRuntimeChannel(
  socket: RuntimeLink,
  handlers: RuntimeHandlers,
) {
  let record: SessionRecord | null = null;
  let commandSeq = 0;
  const pending = new Map<string, (traceId: string | null) => void>();

  const settle = (commandId: string, traceId: string | null) => {
    const resolve = pending.get(commandId);

    pending.delete(commandId);

    resolve?.(traceId);
  };

  const handle = (raw: string) => {
    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }

    const message = asRecord(parsed);
    const op = message?.op;

    if (op === "hello") {
      record = handlers.onHello(
        createSession({
          session: sessionSchema.parse(message?.session),
          socket,
        }),
      );

      return;
    }

    if (op === "event" && record) {
      const event = eventEnvelopeSchema.parse(message?.event);

      record.events.push(event);

      handlers.onEvent(record, event);

      socket.send({ op: "ack", kind: "event", seq: event.seq });

      return;
    }

    if (op === "snapshot" && record) {
      const snapshot = snapshotSchema.parse(message?.snapshot);

      record.snapshot = snapshot;

      handlers.onSnapshot(record, snapshot);

      socket.send({ op: "ack", kind: "snapshot", seq: record.events.length });

      return;
    }

    if (op === "action.done" && typeof message?.commandId === "string") {
      settle(
        message.commandId,
        typeof message.traceId === "string" ? message.traceId : null,
      );
    }
  };

  const click = (target: string, timeoutMs = 2_000) =>
    new Promise<string | null>((resolve) => {
      commandSeq += 1;

      const commandId = `cmd_${commandSeq}`;
      const timer = setTimeout(() => settle(commandId, null), timeoutMs);

      pending.set(commandId, (traceId) => {
        clearTimeout(timer);

        resolve(traceId);
      });

      socket.send({ op: "action.click", commandId, target });
    });

  const close = () => {
    if (record) {
      handlers.onClose(record);
    }
  };

  return { handle, click, close, record: () => record };
}

export type RuntimeChannel = ReturnType<typeof createRuntimeChannel>;
