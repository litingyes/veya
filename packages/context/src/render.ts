import {
  type Diagnostics,
  type JsonObject,
  type JsonValue,
} from "@veya/protocol";
import { type NextHint, type Omitted, type Selection } from "./types.ts";

export function buildNext(omitted: Omitted, sessionId: string, limit: number) {
  const hints: NextHint[] = [];

  const add = (tool: string, reason: string) => {
    if (hints.length < limit) {
      hints.push({ tool, arguments: { sessionId }, reason });
    }
  };

  if (omitted.outline > 0) {
    add("veya_inspect", "The page outline this brief left out");
  }

  if (omitted.components > 0) {
    add("veya_inspect", "Full component tree with bounds and props");
  }

  if (omitted.events > 0) {
    add("veya_events", "The events this brief left out");
  }

  if (omitted.state > 0) {
    add("veya_state", "The full business state");
  }

  if (omitted.signals > 0) {
    add("veya_signals", "All current signals, including passes");
  }

  return hints;
}

export function truncated(omitted: Omitted) {
  return Object.values(omitted).some((count) => count > 0);
}

export function diagnosticTotal(diagnostics: Diagnostics) {
  return (
    diagnostics.errors.length +
    diagnostics.failedRequests.length +
    diagnostics.slowRequests.length +
    (diagnostics.performance ? 1 : 0)
  );
}

export function selectedDiagnostics(selection: Selection) {
  return (
    selection.errors.size +
    selection.failed.size +
    selection.slow.size +
    (selection.performance ? 1 : 0)
  );
}

export function buildState(
  entries: [string, JsonValue][],
  selection: Selection,
) {
  const state: JsonObject = {};

  for (const [key, value] of entries) {
    if (selection.state.has(key)) {
      state[key] = value;
    }
  }

  return state;
}

export function buildDiagnostics(
  diagnostics: Diagnostics,
  selection: Selection,
) {
  const next: Diagnostics = {
    errors: diagnostics.errors.filter((_, index) =>
      selection.errors.has(index),
    ),
    consoleErrors: diagnostics.consoleErrors,
    failedRequests: diagnostics.failedRequests.filter((_, index) =>
      selection.failed.has(index),
    ),
    slowRequests: diagnostics.slowRequests.filter((_, index) =>
      selection.slow.has(index),
    ),
    pendingRequests: diagnostics.pendingRequests,
  };

  if (diagnostics.performance && selection.performance) {
    next.performance = diagnostics.performance;
  }

  return next;
}
