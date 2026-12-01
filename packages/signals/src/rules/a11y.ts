import { makeSignal } from "../signal.ts";
import { type SignalInput } from "../types.ts";

export function unnamedControls(input: SignalInput) {
  const unnamed = input.probes?.unnamedControls ?? [];

  if (unnamed.length === 0) {
    return [
      makeSignal(
        "R006",
        "pass",
        0,
        "Every interactive control has an accessible name.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return unnamed.map((control, index) =>
    makeSignal(
      "R006",
      "fail",
      index,
      `A ${control.role} has no accessible name`,
      { selector: control.role },
      input.snapshot.capturedAt,
    ),
  );
}

export function lowContrast(input: SignalInput) {
  const samples = input.probes?.contrast ?? [];
  const failures = samples.filter((sample) => sample.ratio < 4.5);

  if (failures.length === 0) {
    return [
      makeSignal(
        "R007",
        "pass",
        0,
        "Sampled text meets the AA contrast ratio.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  return failures.map((sample, index) =>
    makeSignal(
      "R007",
      "fail",
      index,
      `${sample.foreground} on ${sample.background} reaches ${sample.ratio.toFixed(2)}:1`,
      { selector: sample.selector },
      input.snapshot.capturedAt,
    ),
  );
}
