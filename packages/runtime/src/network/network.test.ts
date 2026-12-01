import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { createIds } from "../ids.ts";
import { observeNetwork, type RequestEnd } from "./network.ts";

const base = "http://127.0.0.1:5199";

const server = setupServer(
  http.get(`${base}/ok`, () => HttpResponse.json({ ok: true })),
  http.get(`${base}/fail`, () =>
    HttpResponse.json({ error: "boom" }, { status: 500 }),
  ),
  http.get(`${base}/broken`, () => HttpResponse.error()),
);

beforeAll(() => {
  server.listen({ onUnhandledFrame: "error" });
});

afterAll(() => {
  server.close();
});

function watch() {
  const starts: string[] = [];
  const ends: RequestEnd[] = [];

  const network = observeNetwork({
    nextId: createIds("req"),
    now: () => Date.now(),
    onStart: (input) => starts.push(input.requestId),
    onEnd: (input) => ends.push(input),
  });

  return { starts, ends, network };
}

describe("network observer", () => {
  it("records the status and duration of a successful request", async () => {
    const { starts, ends, network } = watch();

    await fetch(`${base}/ok`);

    network.restore();

    expect(starts).toHaveLength(1);
    expect(ends[0]?.status).toBe(200);
    expect(ends[0]?.ok).toBe(true);
  });

  it("records a failing status without swallowing the response", async () => {
    const { ends, network } = watch();

    const response = await fetch(`${base}/fail`);

    network.restore();

    expect(response.status).toBe(500);
    expect(ends[0]?.ok).toBe(false);
    expect(ends[0]?.status).toBe(500);
  });

  it("records a transport failure and rethrows it", async () => {
    const { ends, network } = watch();

    await expect(fetch(`${base}/broken`)).rejects.toThrow(
      /fetch failed|network/i,
    );

    network.restore();

    expect(ends[0]?.status).toBeUndefined();
    expect(ends[0]?.ok).toBe(false);
    expect(ends[0]?.message).toBeTruthy();
  });

  it("stops observing after restore", async () => {
    const { ends, network } = watch();

    network.restore();

    await fetch(`${base}/ok`);

    expect(ends).toEqual([]);
  });
});
