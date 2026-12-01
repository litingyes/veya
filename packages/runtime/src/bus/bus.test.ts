import { describe, expect, it } from "vite-plus/test";
import { createIds } from "../ids.ts";
import { createBus } from "./bus.ts";

function setup(bufferSize: number) {
  let clock = 1_000;

  const bus = createBus({
    sessionId: "ses_test",
    bufferSize,
    nextId: createIds("evt"),
    now: () => {
      clock += 1;

      return clock;
    },
    trace: () => ({ traceId: "trc_test", spanId: "spn_test" }),
  });

  return bus;
}

describe("event bus", () => {
  it("numbers events in emission order", () => {
    const bus = setup(10);

    bus.emit({ type: "session.hello", payload: {} });

    bus.emit({ type: "component.mounted", payload: { componentId: "a" } });

    const events = bus.events();

    expect(events.map((event) => event.seq)).toEqual([0, 1]);
  });

  it("keeps only the newest events under pressure", () => {
    const bus = setup(3);

    for (let index = 0; index < 6; index += 1) {
      bus.emit({ type: "error.console", payload: { message: `m${index}` } });
    }

    const events = bus.events();

    expect(events).toHaveLength(3);
    expect(events.map((event) => event.seq)).toEqual([3, 4, 5]);
  });

  it("returns events after a sequence number", () => {
    const bus = setup(10);

    bus.emit({ type: "session.hello", payload: {} });

    bus.emit({ type: "session.hello", payload: {} });

    bus.emit({ type: "session.hello", payload: {} });

    expect(bus.events(1).map((event) => event.seq)).toEqual([2]);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const bus = setup(10);
    const seen: number[] = [];
    const stop = bus.subscribe((event) => seen.push(event.seq));

    bus.emit({ type: "session.hello", payload: {} });

    stop();

    bus.emit({ type: "session.hello", payload: {} });

    expect(seen).toEqual([0]);
  });
});
