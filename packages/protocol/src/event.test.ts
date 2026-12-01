import { describe, expect, it } from "vite-plus/test";
import { EVENT_TYPES, eventEnvelopeSchema } from "./event.ts";

const envelope = {
  id: "evt_1",
  seq: 3,
  sessionId: "ses_1",
  traceId: "trc_1",
  spanId: "spn_1",
  t: 1_795_760_000_000,
  source: "runtime" as const,
  payload: {},
};

describe("event envelope", () => {
  it.each(EVENT_TYPES.map((type) => [type]))("accepts %s", (type) => {
    const parsed = eventEnvelopeSchema.parse({ ...envelope, type });

    expect(parsed.type).toBe(type);
  });

  it("rejects an event type outside the protocol", () => {
    const result = eventEnvelopeSchema.safeParse({
      ...envelope,
      type: "component.exploded",
    });

    expect(result.success).toBe(false);
  });

  it("rejects an envelope without a trace", () => {
    const { traceId, ...untraced } = envelope;

    const result = eventEnvelopeSchema.safeParse({
      ...untraced,
      type: "state.changed",
    });

    expect(traceId).toBe("trc_1");
    expect(result.success).toBe(false);
  });

  it("carries a nested payload unchanged", () => {
    const parsed = eventEnvelopeSchema.parse({
      ...envelope,
      type: "network.request.completed",
      payload: { requestId: "req_1", status: 500, nested: { ok: false } },
    });

    expect(parsed.payload).toEqual({
      requestId: "req_1",
      status: 500,
      nested: { ok: false },
    });
  });
});
