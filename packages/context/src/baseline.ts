import {
  PROTOCOL_VERSION,
  type ContextComponent,
  type EventEnvelope,
  type JsonValue,
} from "@veya/protocol";
import { summarizeEvent } from "./events.ts";
import { capabilitiesOf } from "./capabilities.ts";
import { byteLength } from "./budget.ts";
import { createAdder, trimDocument } from "./packing.ts";
import { pageOf } from "./page.ts";
import { projectComponents, stateEntries } from "./project.ts";
import {
  buildDiagnostics,
  buildNext,
  buildState,
  diagnosticTotal,
  selectedDiagnostics,
  truncated,
} from "./render.ts";
import {
  emptySelection,
  failingSignals,
  isInteractive,
  isOutlinePriority,
  isProblem,
} from "./selection.ts";
import {
  type Baseline,
  type ContextCompileInput,
  type Omitted,
} from "./types.ts";

const maxNext = 4;
const recentEvents = 12;

function recentStateKeys(
  events: EventEnvelope[],
  entries: [string, JsonValue][],
) {
  const known = new Set(entries.map(([key]) => key));
  const keys: string[] = [];

  for (const event of events.toReversed()) {
    if (event.type !== "state.changed") {
      continue;
    }

    const path = event.payload.path;

    if (typeof path !== "string") {
      continue;
    }

    const key = path.split(".")[0] ?? "";

    if (key && known.has(key) && !keys.includes(key)) {
      keys.push(key);
    }
  }

  return keys;
}

export function compileBaseline(
  input: ContextCompileInput,
  since: string | undefined,
  maxBytes: number,
) {
  const selection = emptySelection();
  const added: (() => void)[] = [];
  let nextLimit = maxNext;

  const signals = failingSignals(input.signals);

  const outline = input.snapshot.channel.runtime
    ? []
    : (input.snapshot.outline ?? []);

  const components = projectComponents(input.snapshot.components);
  const entries = stateEntries(input.snapshot.state);
  const recent = input.events.slice(-recentEvents).map(summarizeEvent);
  const diagnostics = input.snapshot.diagnostics;
  const page = pageOf(input);
  const sessionId = input.session.id;

  const build = () => {
    const omitted: Omitted = {
      outline: outline.length - selection.outline.size,
      components: components.length - selection.components.size,
      state: entries.length - selection.state.size,
      events: input.events.length - selection.events.size,
      signals: signals.length - selection.signals.size,
      diagnostics:
        diagnosticTotal(diagnostics) - selectedDiagnostics(selection),
    };

    const document: Baseline = {
      protocolVersion: PROTOCOL_VERSION,
      sessionId,
      cursor: input.cursor,
      generatedAt: input.now,
      baseline: true,
      budget: {
        maxBytes,
        usedBytes: 0,
        truncated: truncated(omitted),
      },
      page,
      capabilities: capabilitiesOf(input.snapshot),
      signals: signals.filter((_, index) => selection.signals.has(index)),
      ...(outline.length > 0
        ? {
            outline: outline.filter((_, index) => selection.outline.has(index)),
          }
        : {}),
      components: components.filter((component) =>
        selection.components.has(component.id),
      ),
      state: buildState(entries, selection),
      diagnostics: buildDiagnostics(diagnostics, selection),
      events: recent
        .filter((event) => selection.events.has(event.seq))
        .toSorted((left, right) => left.seq - right.seq),
      omitted,
      next: buildNext(omitted, sessionId, nextLimit),
    };

    if (since) {
      document.baselineReason = "cursor_unavailable";
    }

    return document;
  };

  const fits = () => byteLength(build()) <= maxBytes;
  const tryAdd = createAdder(fits, added);

  signals.forEach((_, index) => {
    tryAdd(
      () => selection.signals.add(index),
      () => selection.signals.delete(index),
    );
  });

  for (const [index, node] of outline.entries()) {
    if (!isOutlinePriority(node.role)) {
      continue;
    }

    tryAdd(
      () => selection.outline.add(index),
      () => selection.outline.delete(index),
    );
  }

  const addComponent = (component: ContextComponent) => {
    if (selection.components.has(component.id)) {
      return;
    }

    tryAdd(
      () => selection.components.add(component.id),
      () => selection.components.delete(component.id),
    );
  };

  const problem = components.filter(isProblem);

  const interactive = components.filter(
    (component) => !isProblem(component) && isInteractive(component),
  );

  const rest = components.filter(
    (component) => !isProblem(component) && !isInteractive(component),
  );

  for (const component of problem) {
    addComponent(component);
  }

  const recentKeys = recentStateKeys(input.events, entries);

  const stateOrder = [
    ...recentKeys,
    ...entries.map(([key]) => key).filter((key) => !recentKeys.includes(key)),
  ];

  for (const key of stateOrder) {
    tryAdd(
      () => selection.state.add(key),
      () => selection.state.delete(key),
    );
  }

  for (const index of diagnostics.failedRequests
    .map((_, position) => position)
    .toReversed()) {
    tryAdd(
      () => selection.failed.add(index),
      () => selection.failed.delete(index),
    );
  }

  for (const index of diagnostics.errors
    .map((_, position) => position)
    .toReversed()) {
    tryAdd(
      () => selection.errors.add(index),
      () => selection.errors.delete(index),
    );
  }

  for (const index of diagnostics.slowRequests
    .map((_, position) => position)
    .toReversed()) {
    tryAdd(
      () => selection.slow.add(index),
      () => selection.slow.delete(index),
    );
  }

  if (diagnostics.performance) {
    tryAdd(
      () => {
        selection.performance = true;
      },
      () => {
        selection.performance = false;
      },
    );
  }

  for (const component of interactive) {
    addComponent(component);
  }

  for (const event of recent.toReversed()) {
    tryAdd(
      () => selection.events.add(event.seq),
      () => selection.events.delete(event.seq),
    );
  }

  for (const component of rest) {
    addComponent(component);
  }

  for (const [index, node] of outline.entries()) {
    if (isOutlinePriority(node.role)) {
      continue;
    }

    tryAdd(
      () => selection.outline.add(index),
      () => selection.outline.delete(index),
    );
  }

  return trimDocument(build, maxBytes, added, () => {
    nextLimit = Math.max(0, nextLimit - 1);
  });
}
