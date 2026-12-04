import { type EventEnvelope, type Expectation } from "@veya/protocol";
import { scopedEvents } from "../events/query.ts";
import { type SessionRecord } from "../session/session.ts";
import { evaluateExpectation } from "./expect.ts";

export function waitForExpectation(input: {
  record: SessionRecord;
  scope: { traceId: string; fromIndex: number };
  expect: Expectation;
  timeoutMs: number;
  onUpdate: (listener: () => void) => () => void;
}) {
  const { record, scope, expect, timeoutMs, onUpdate } = input;

  return new Promise<{ events: EventEnvelope[]; missing: string[] }>(
    (resolve) => {
      let unsubscribe: (() => void) | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let done = false;

      const finish = () => {
        if (done) {
          return;
        }

        done = true;

        if (timer) {
          clearTimeout(timer);
        }

        unsubscribe?.();

        const events = scopedEvents(record, scope);

        const { missing } = evaluateExpectation({
          events,
          state: record.snapshot?.state ?? {},
          expect,
        });

        resolve({ events, missing });
      };

      const check = () => {
        const { missing } = evaluateExpectation({
          events: scopedEvents(record, scope),
          state: record.snapshot?.state ?? {},
          expect,
        });

        if (missing.length === 0) {
          finish();
        }
      };

      timer = setTimeout(finish, timeoutMs);

      unsubscribe = onUpdate(check);

      check();
    },
  );
}
