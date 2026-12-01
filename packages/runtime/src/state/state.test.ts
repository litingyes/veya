import { describe, expect, it } from "vite-plus/test";
import { createState } from "./state.ts";
import { toJsonValue } from "./sanitize.ts";

describe("runtime state", () => {
  it("reports only the keys that changed", () => {
    const changes: string[] = [];

    const state = createState({
      onChange: (change) => changes.push(change.path),
    });

    state.set("dashboard", { loading: true, items: 0 });

    state.set("dashboard", { loading: false, items: 0 });

    expect(changes).toEqual(["dashboard", "dashboard.loading"]);
  });

  it("keeps unchanged nested values out of the change stream", () => {
    const changes: string[] = [];

    const state = createState({
      onChange: (change) => changes.push(change.path),
    });

    state.set("revenue", { range: { from: 1, to: 2 }, total: 10 });

    state.set("revenue", { range: { from: 1, to: 2 }, total: 10 });

    expect(changes).toEqual(["revenue"]);
  });

  it("survives values that cannot be serialised", () => {
    const changes: string[] = [];

    const state = createState({
      onChange: (change) => changes.push(change.path),
    });

    const circular: Record<string, unknown> = { at: new Date(0) };

    circular.self = circular;

    state.set("odd", { at: new Date(0), map: new Map([["a", 1]]), circular });

    expect(state.get("odd")).toEqual({
      at: new Date(0).toISOString(),
      map: [["a", 1]],
      circular: { at: new Date(0).toISOString(), self: "[circular]" },
    });

    expect(changes).toEqual(["odd"]);
  });

  it("reads a nested path and falls back to null", () => {
    const state = createState({ onChange: () => {} });

    state.set("projects", { count: 2, items: [] });

    expect(state.get("projects.count")).toBe(2);
    expect(state.get("projects.missing")).toBeNull();
    expect(state.get("unknown.path")).toBeNull();
  });
});

describe("toJsonValue", () => {
  it("drops functions and non-finite numbers", () => {
    expect(toJsonValue({ run: () => {}, value: Number.NaN })).toEqual({
      run: null,
      value: null,
    });
  });
});
