import {
  PROTOCOL_VERSION,
  type ContextComponent,
  type Snapshot,
} from "@veya/protocol";
import { capabilitiesOf } from "./capabilities.ts";
import { byteLength } from "./budget.ts";
import { diffComponents, diffState } from "./diff.ts";
import { summarizeEvent } from "./events.ts";
import { createAdder, trimDocument } from "./packing.ts";
import { pageOf } from "./page.ts";
import { projectComponents } from "./project.ts";
import { buildNext, truncated } from "./render.ts";
import { emptySelection, failingSignals } from "./selection.ts";
import { type ContextCompileInput, type Diff, type Omitted } from "./types.ts";

const maxNext = 4;

export function compileDiff(
  input: ContextCompileInput,
  base: { seq: number; snapshot: Snapshot },
  since: string,
  maxBytes: number,
) {
  const selection = emptySelection();
  const added: (() => void)[] = [];
  let nextLimit = maxNext;

  const signals = failingSignals(input.signals);
  const current = projectComponents(input.snapshot.components);
  const previous = projectComponents(base.snapshot.components);
  const componentChanges = diffComponents(previous, current);
  const stateChanges = diffState(base.snapshot.state, input.snapshot.state);

  const events = input.events
    .filter((event) => event.seq > base.seq)
    .map(summarizeEvent)
    .toSorted((left, right) => left.seq - right.seq);

  const page = pageOf(input);
  const sessionId = input.session.id;

  const build = () => {
    const omitted: Omitted = {
      outline: 0,
      components:
        componentChanges.added.length +
        componentChanges.changed.length +
        componentChanges.removed.length -
        selection.added.size -
        selection.changed.size -
        selection.removed.size,
      state: stateChanges.length - selection.stateChanges.size,
      events: events.length - selection.events.size,
      signals: signals.length - selection.signals.size,
      diagnostics: 0,
    };

    const document: Diff = {
      protocolVersion: PROTOCOL_VERSION,
      sessionId,
      cursor: input.cursor,
      generatedAt: input.now,
      baseline: false,
      since,
      budget: {
        maxBytes,
        usedBytes: 0,
        truncated: truncated(omitted),
      },
      page,
      capabilities: capabilitiesOf(input.snapshot),
      signals: signals.filter((_, index) => selection.signals.has(index)),
      changes: {
        components: {
          added: componentChanges.added.filter((component) =>
            selection.added.has(component.id),
          ),
          removed: componentChanges.removed.filter((id) =>
            selection.removed.has(id),
          ),
          changed: componentChanges.changed.filter((component) =>
            selection.changed.has(component.id),
          ),
        },
        state: stateChanges.filter((change) =>
          selection.stateChanges.has(change.path),
        ),
        events: events
          .filter((event) => selection.events.has(event.seq))
          .toSorted((left, right) => left.seq - right.seq),
      },
      omitted,
      next: buildNext(omitted, sessionId, nextLimit),
    };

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

  const addComponent = (component: ContextComponent, target: Set<string>) => {
    tryAdd(
      () => target.add(component.id),
      () => target.delete(component.id),
    );
  };

  for (const component of componentChanges.added) {
    addComponent(component, selection.added);
  }

  for (const component of componentChanges.changed) {
    addComponent(component, selection.changed);
  }

  for (const id of componentChanges.removed) {
    tryAdd(
      () => selection.removed.add(id),
      () => selection.removed.delete(id),
    );
  }

  for (const change of stateChanges) {
    tryAdd(
      () => selection.stateChanges.add(change.path),
      () => selection.stateChanges.delete(change.path),
    );
  }

  for (const event of events.toReversed()) {
    tryAdd(
      () => selection.events.add(event.seq),
      () => selection.events.delete(event.seq),
    );
  }

  return trimDocument(build, maxBytes, added, () => {
    nextLimit = Math.max(0, nextLimit - 1);
  });
}
