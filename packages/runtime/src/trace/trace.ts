export interface Trace {
  traceId: string;
  spanId: string;
  startedAt: number;
}

export function createTracer(options: {
  nextId: () => string;
  now: () => number;
  idleMs: number;
}) {
  let active: Trace | null = null;
  let expiresAt = 0;

  const begin = () => {
    active = {
      traceId: options.nextId(),
      spanId: options.nextId(),
      startedAt: options.now(),
    };

    expiresAt = options.now() + options.idleMs;

    return active;
  };

  const current = () => {
    if (active && options.now() <= expiresAt) {
      expiresAt = options.now() + options.idleMs;

      return active;
    }

    return begin();
  };

  const child = () => {
    const parent = current();

    return {
      traceId: parent.traceId,
      spanId: options.nextId(),
      startedAt: options.now(),
    };
  };

  return { begin, current, child };
}

export type Tracer = ReturnType<typeof createTracer>;
