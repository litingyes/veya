import { makeSignal } from "../signal.ts";
import { type SignalInput } from "../types.ts";

export function horizontalOverflow(input: SignalInput) {
  const probe = input.probes?.overflow;

  if (!probe) {
    return [
      makeSignal(
        "R005",
        "pass",
        0,
        "No layout probe was captured for this session.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  if (probe.scrollWidth <= probe.innerWidth + 1) {
    return [
      makeSignal(
        "R005",
        "pass",
        0,
        `No horizontal overflow at ${probe.viewport.width}px.`,
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return [
    makeSignal(
      "R005",
      "fail",
      0,
      `The page scrolls horizontally at ${probe.viewport.width}px: ${probe.scrollWidth}px of content in ${probe.innerWidth}px`,
      {
        ...(probe.artifactId ? { artifactId: probe.artifactId } : {}),
        selector: "html",
      },
      input.snapshot.capturedAt,
    ),
  ];
}
