import { makeSignal } from "../signal.ts";
import { type SignalInput } from "../types.ts";

function format(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function visualDifferences(input: SignalInput) {
  const report = input.visual;

  if (!report) {
    return [
      makeSignal(
        "R009",
        "pass",
        0,
        "No visual comparison was captured for this session.",
        {},
        input.snapshot.capturedAt,
      ),
    ];
  }

  if (report.error) {
    return [
      makeSignal(
        "R009",
        "pass",
        0,
        `The last visual comparison did not complete: ${report.error.code}.`,
        {},
        report.capturedAt,
      ),
    ];
  }

  const failing = report.targets.filter(
    (target) => target.differences.length > 0,
  );

  const tokenCount =
    report.tokens.changed.length + report.tokens.missing.length;

  if (failing.length === 0 && tokenCount === 0) {
    return [
      makeSignal(
        "R009",
        "pass",
        0,
        `The page matched the reference at ${report.viewport.width}×${report.viewport.height}.`,
        {},
        report.capturedAt,
      ),
    ];
  }

  const signals = failing.map((target, index) => {
    const details = target.differences
      .slice(0, 3)
      .map(
        (difference) =>
          `${difference.property} ${format(difference.expected)} → ${format(difference.actual)}`,
      )
      .join("; ");

    const more =
      target.differences.length > 3
        ? ` and ${target.differences.length - 3} more`
        : "";

    const count = target.differences.length;

    return makeSignal(
      "R009",
      "fail",
      index,
      `${count} difference${count === 1 ? "" : "s"} on ${target.target}: ${details}${more}`,
      {
        ...(target.componentId ? { componentId: target.componentId } : {}),
        ...(target.source ? { source: target.source } : {}),
        selector: target.target,
        ...(report.artifacts ? { artifactId: report.artifacts.live } : {}),
      },
      report.capturedAt,
    );
  });

  if (tokenCount > 0) {
    const names = [
      ...report.tokens.changed.map((token) => token.name),
      ...report.tokens.missing,
    ]
      .slice(0, 5)
      .join(", ");

    signals.push(
      makeSignal(
        "R009",
        "fail",
        signals.length,
        `${tokenCount} design token${tokenCount === 1 ? "" : "s"} differ from the reference: ${names}`,
        report.artifacts ? { artifactId: report.artifacts.reference } : {},
        report.capturedAt,
      ),
    );
  }

  return signals;
}
