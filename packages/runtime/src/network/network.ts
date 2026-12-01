export interface RequestStart {
  requestId: string;
  method: string;
  url: string;
}

export interface RequestEnd {
  requestId: string;
  method: string;
  url: string;
  status?: number;
  durationMs: number;
  ok: boolean;
  message?: string;
}

const maxUrlLength = 500;

function shorten(url: string) {
  return url.length > maxUrlLength ? `${url.slice(0, maxUrlLength)}...` : url;
}

function methodOf(input: RequestInfo | URL, init?: RequestInit) {
  if (init?.method) {
    return init.method.toUpperCase();
  }

  if (typeof input === "object" && "method" in input) {
    return input.method.toUpperCase();
  }

  return "GET";
}

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") {
    return input;
  }

  if (input instanceof URL) {
    return input.toString();
  }

  return input.url;
}

export function observeNetwork(options: {
  nextId: () => string;
  now: () => number;
  onStart: (input: RequestStart) => void;
  onEnd: (input: RequestEnd) => void;
  scope?: { fetch: typeof fetch };
}) {
  const scope = options.scope ?? globalThis;
  const original = scope.fetch;
  let pending = 0;
  let closed = false;

  const wrapped: typeof fetch = async (input, init) => {
    const requestId = options.nextId();
    const method = methodOf(input, init);
    const url = shorten(urlOf(input));
    const startedAt = options.now();

    pending += 1;

    options.onStart({ requestId, method, url });

    try {
      const response = await original(input, init);

      pending -= 1;

      options.onEnd({
        requestId,
        method,
        url,
        status: response.status,
        durationMs: Math.max(0, options.now() - startedAt),
        ok: response.ok,
      });

      return response;
    } catch (error) {
      pending -= 1;

      options.onEnd({
        requestId,
        method,
        url,
        durationMs: Math.max(0, options.now() - startedAt),
        ok: false,
        message: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  };

  scope.fetch = wrapped;

  return {
    restore: () => {
      if (!closed) {
        closed = true;

        scope.fetch = original;
      }
    },
    pending: () => pending,
  };
}
