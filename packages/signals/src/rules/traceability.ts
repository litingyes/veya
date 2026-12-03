import { makeSignal } from "../signal.ts";
import { type SignalInput } from "../types.ts";
import { walkComponents } from "../walk.ts";

export function missingSources(input: SignalInput) {
  if (!input.snapshot.channel.runtime) {
    return [
      makeSignal(
        "R008",
        "pass",
        0,
        "Not applicable: the page has no Veya runtime.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  const missing = walkComponents(input.snapshot.components).filter(
    (node) => node.source === null,
  );

  if (missing.length === 0) {
    return [
      makeSignal(
        "R008",
        "pass",
        0,
        "Every reported component carries a source location.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return missing.map((node, index) =>
    makeSignal(
      "R008",
      "fail",
      index,
      `${node.name ?? node.type} has no source location`,
      { componentId: node.id },
      input.snapshot.capturedAt,
    ),
  );
}
