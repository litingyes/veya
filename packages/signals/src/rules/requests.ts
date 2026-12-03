import { makeSignal } from "../signal.ts";
import { type SignalInput } from "../types.ts";
import { walkComponents } from "../walk.ts";

export function failedRequests(input: SignalInput) {
  const failures = input.snapshot.diagnostics.failedRequests;

  if (failures.length === 0) {
    return [
      makeSignal(
        "R003",
        "pass",
        0,
        "Every request completed without a failing status.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return failures.map((failure, index) =>
    makeSignal(
      "R003",
      "fail",
      index,
      `${failure.method} ${failure.url} failed with ${failure.status ?? failure.message ?? "a transport error"}`,
      { requestId: failure.requestId },
      input.snapshot.capturedAt,
    ),
  );
}

export function stuckLoading(input: SignalInput) {
  if (!input.snapshot.channel.runtime) {
    return [
      makeSignal(
        "R004",
        "pass",
        0,
        "Not applicable: the page has no Veya runtime.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  const failures = input.snapshot.diagnostics.failedRequests;

  if (failures.length === 0) {
    return [
      makeSignal(
        "R004",
        "pass",
        0,
        "No component is stuck behind a failed request.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  const stuck = walkComponents(input.snapshot.components).filter(
    (node) => node.loading === true || node.dataStatus === "loading",
  );

  if (stuck.length === 0) {
    return [
      makeSignal(
        "R004",
        "pass",
        0,
        "No component is stuck behind a failed request.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return stuck.map((node, index) =>
    makeSignal(
      "R004",
      "fail",
      index,
      `${node.name ?? node.type} stayed in a loading state after a request failed`,
      {
        componentId: node.id,
        ...(node.source ? { source: node.source } : {}),
        requestId: failures[0]?.requestId,
      },
      input.snapshot.capturedAt,
    ),
  );
}
