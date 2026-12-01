import { type EventEnvelope, type Snapshot } from "@veya/protocol";
import { makeSignal } from "../signal.ts";
import { type SignalInput } from "../types.ts";

function sourceFor(snapshot: Snapshot, componentId: string) {
  const stack = [...snapshot.components];

  while (stack.length > 0) {
    const node = stack.pop();

    if (!node) {
      continue;
    }

    if (node.id === componentId && node.source) {
      return node.source;
    }

    stack.push(...(node.children ?? []));
  }

  return null;
}

export function uncaughtErrors(input: SignalInput) {
  const failures = input.events.filter(
    (event) => event.type === "error.uncaught",
  );

  if (failures.length === 0) {
    return [
      makeSignal(
        "R001",
        "pass",
        0,
        "No uncaught error was observed.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return failures.map((event: EventEnvelope, index) => {
    const componentId =
      typeof event.payload.componentId === "string"
        ? event.payload.componentId
        : undefined;

    const source = componentId ? sourceFor(input.snapshot, componentId) : null;

    const message =
      typeof event.payload.message === "string"
        ? event.payload.message
        : "Uncaught error";

    return makeSignal(
      "R001",
      "fail",
      index,
      message,
      {
        traceId: event.traceId,
        ...(componentId ? { componentId } : {}),
        ...(source ? { source } : {}),
      },
      input.snapshot.capturedAt,
    );
  });
}

export function consoleErrors(input: SignalInput) {
  const failures = input.events.filter(
    (event) => event.type === "error.console",
  );

  if (failures.length === 0) {
    return [
      makeSignal(
        "R002",
        "pass",
        0,
        "No console error was observed.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return failures.map((event, index) =>
    makeSignal(
      "R002",
      "fail",
      index,
      typeof event.payload.message === "string"
        ? event.payload.message
        : "Console error",
      { traceId: event.traceId },
      input.snapshot.capturedAt,
    ),
  );
}
