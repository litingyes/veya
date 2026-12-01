import {
  type Diagnostics,
  type EventEnvelope,
  type NetworkFailure,
} from "@veya/protocol";

function readString(payload: EventEnvelope["payload"], key: string) {
  const value = payload[key];

  return typeof value === "string" ? value : "";
}

function readNumber(payload: EventEnvelope["payload"], key: string) {
  const value = payload[key];

  return typeof value === "number" ? value : undefined;
}

function failureOf(event: EventEnvelope) {
  return {
    requestId: readString(event.payload, "requestId"),
    url: readString(event.payload, "url"),
    method: readString(event.payload, "method"),
    status: readNumber(event.payload, "status"),
    durationMs: readNumber(event.payload, "durationMs") ?? 0,
    message: readString(event.payload, "message") || undefined,
  };
}

export function createDiagnostics(options: {
  now: () => number;
  slowRequestMs?: number;
  maxErrors?: number;
}) {
  const slowRequestMs = options.slowRequestMs ?? 1_000;
  const maxErrors = options.maxErrors ?? 20;
  const errors: Diagnostics["errors"] = [];
  const failedRequests: NetworkFailure[] = [];
  const slowRequests: NetworkFailure[] = [];
  let consoleErrors = 0;
  let pendingRequests = 0;
  let performance: Diagnostics["performance"];

  const record = (event: EventEnvelope) => {
    if (event.type === "error.uncaught") {
      const componentId = readString(event.payload, "componentId");

      errors.push({
        message: readString(event.payload, "message"),
        ...(componentId ? { componentId } : {}),
        traceId: event.traceId,
        t: event.t,
      });

      if (errors.length > maxErrors) {
        errors.shift();
      }

      return;
    }

    if (event.type === "error.console") {
      consoleErrors += 1;

      return;
    }

    if (event.type === "network.request.started") {
      pendingRequests += 1;

      return;
    }

    if (
      event.type === "network.request.completed" ||
      event.type === "network.request.failed"
    ) {
      pendingRequests = Math.max(0, pendingRequests - 1);

      const failure = failureOf(event);

      if (event.type === "network.request.failed") {
        failedRequests.push(failure);
      } else if (failure.status !== undefined && failure.status >= 400) {
        failedRequests.push(failure);
      }

      if (failure.durationMs >= slowRequestMs) {
        slowRequests.push(failure);
      }
    }
  };

  return {
    record,
    setPerformance: (next: Diagnostics["performance"]) => {
      performance = next;
    },
    snapshot: () => ({
      errors: [...errors],
      consoleErrors,
      failedRequests: [...failedRequests],
      slowRequests: [...slowRequests],
      pendingRequests,
      performance,
    }),
  };
}
