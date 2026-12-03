import { type Signal } from "@veya/protocol";
import { lowContrast, unnamedControls } from "./rules/a11y.ts";
import { consoleErrors, uncaughtErrors } from "./rules/errors.ts";
import { horizontalOverflow } from "./rules/layout.ts";
import { failedRequests, stuckLoading } from "./rules/requests.ts";
import { missingSources } from "./rules/traceability.ts";
import { visualDifferences } from "./rules/visual.ts";
import { type SignalInput } from "./types.ts";

export function evaluateSignals(input: SignalInput) {
  const signals: Signal[] = [
    ...uncaughtErrors(input),
    ...consoleErrors(input),
    ...failedRequests(input),
    ...stuckLoading(input),
    ...horizontalOverflow(input),
    ...unnamedControls(input),
    ...lowContrast(input),
    ...missingSources(input),
    ...visualDifferences(input),
  ];

  return signals.toSorted(
    (left, right) =>
      left.rule.localeCompare(right.rule) || left.id.localeCompare(right.id),
  );
}
