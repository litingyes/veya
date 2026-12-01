import {
  type EventEnvelope,
  type EventSource,
  type EventType,
  type JsonObject,
} from "@veya/protocol";

export interface EmitInput {
  type: EventType;
  payload: JsonObject;
  source?: EventSource;
  traceId?: string;
  spanId?: string;
  parentSpanId?: string;
}

export interface EventBus {
  emit(input: EmitInput): EventEnvelope;
  events(since?: number): EventEnvelope[];
  subscribe(listener: (event: EventEnvelope) => void): () => void;
  size(): number;
}

export function createBus(options: {
  sessionId: string;
  bufferSize: number;
  nextId: () => string;
  now: () => number;
  trace: () => { traceId: string; spanId: string };
}) {
  const buffer: EventEnvelope[] = [];
  const listeners = new Set<(event: EventEnvelope) => void>();
  let seq = 0;

  const emit = (input: EmitInput) => {
    const trace = options.trace();

    const envelope: EventEnvelope = {
      id: options.nextId(),
      seq,
      sessionId: options.sessionId,
      traceId: input.traceId ?? trace.traceId,
      spanId: input.spanId ?? trace.spanId,
      t: options.now(),
      source: input.source ?? "runtime",
      type: input.type,
      payload: input.payload,
    };

    if (input.parentSpanId) {
      envelope.parentSpanId = input.parentSpanId;
    }

    seq += 1;

    buffer.push(envelope);

    if (buffer.length > options.bufferSize) {
      buffer.splice(0, buffer.length - options.bufferSize);
    }

    for (const listener of listeners) {
      listener(envelope);
    }

    return envelope;
  };

  const events = (since?: number) => {
    if (since === undefined) {
      return [...buffer];
    }

    return buffer.filter((event) => event.seq > since);
  };

  const subscribe = (listener: (event: EventEnvelope) => void) => {
    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  };

  return { emit, events, subscribe, size: () => buffer.length };
}
