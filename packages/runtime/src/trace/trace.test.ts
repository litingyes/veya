import { describe, expect, it } from "vite-plus/test";
import { createIds } from "../ids.ts";
import { createTracer } from "./trace.ts";

function setup(idleMs: number) {
  let clock = 1_000;

  const tracer = createTracer({
    nextId: createIds("id"),
    now: () => clock,
    idleMs,
  });

  return {
    tracer,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("tracer", () => {
  it("keeps the trace alive while work keeps arriving", () => {
    const { tracer, advance } = setup(50);
    const first = tracer.begin();

    advance(40);

    const second = tracer.current();

    expect(second.traceId).toBe(first.traceId);
  });

  it("starts a new trace once the window closes", () => {
    const { tracer, advance } = setup(50);
    const first = tracer.begin();

    advance(80);

    const second = tracer.current();

    expect(second.traceId).not.toBe(first.traceId);
  });

  it("keeps the trace id and changes the span id for children", () => {
    const { tracer } = setup(50);
    const root = tracer.begin();
    const child = tracer.child();

    expect(child.traceId).toBe(root.traceId);
    expect(child.spanId).not.toBe(root.spanId);
  });
});
