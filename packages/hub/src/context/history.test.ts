import { describe, expect, it } from "vite-plus/test";
import { type Snapshot } from "@veya/protocol";
import { createHistory } from "./history.ts";

function snapshot(capturedAt: number) {
  const value: Snapshot = {
    protocolVersion: "0.1",
    sessionId: "ses_history",
    capturedAt,
    url: "http://127.0.0.1:5173/",
    route: "/",
    viewport: { width: 1_440, height: 900, dpr: 1 },
    components: [],
    state: {},
    diagnostics: {
      errors: [],
      consoleErrors: 0,
      failedRequests: [],
      slowRequests: [],
      pendingRequests: 0,
    },
    channel: { runtime: true, cdp: false },
  };

  return value;
}

describe("context history", () => {
  it("keeps a bounded window and finds points by cursor", () => {
    const history = createHistory({ limit: 2, sessionId: "ses_history" });
    const first = history.add(snapshot(1_000), -1);
    const second = history.add(snapshot(2_000), 4);
    const third = history.add(snapshot(3_000), 9);

    expect(history.latest()?.cursor).toBe(third.cursor);
    expect(history.find(first.cursor)).toBeNull();

    expect(history.find(second.cursor)).toMatchObject({
      seq: 4,
      capturedAt: 2_000,
    });

    expect(history.find(third.cursor)?.snapshot.capturedAt).toBe(3_000);
  });

  it("keeps at least one point", () => {
    const history = createHistory({ limit: 0, sessionId: "ses_history" });
    const first = history.add(snapshot(1_000), -1);
    const second = history.add(snapshot(2_000), 1);

    expect(history.find(first.cursor)).toBeNull();
    expect(history.latest()?.cursor).toBe(second.cursor);
  });
});
