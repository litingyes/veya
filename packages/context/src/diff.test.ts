import { describe, expect, it } from "vite-plus/test";
import { type ContextComponent } from "@veya/protocol";
import { diffComponents, diffState } from "./diff.ts";

function component(id: string, fields: Partial<ContextComponent> = {}) {
  return {
    id,
    type: "Panel",
    status: "mounted" as const,
    visible: true,
    source: { file: "src/App.tsx", line: 1 },
    ...fields,
  };
}

describe("context diff", () => {
  it("classifies added, removed and changed components", () => {
    const changes = diffComponents(
      [component("a"), component("b")],
      [component("a", { dataStatus: "ready" }), component("c")],
    );

    expect(changes.added.map((entry) => entry.id)).toEqual(["c"]);
    expect(changes.removed).toEqual(["b"]);
    expect(changes.changed.map((entry) => entry.id)).toEqual(["a"]);
  });

  it("reports nested state changes sorted by path", () => {
    const changes = diffState(
      { dashboard: { count: 0, tags: ["a"] }, other: 1 },
      {
        dashboard: { count: 1, tags: ["a", "b"], label: "收入" },
      },
    );

    expect(changes.map((change) => change.path)).toEqual([
      "dashboard.count",
      "dashboard.label",
      "dashboard.tags",
      "other",
    ]);

    expect(changes[0]).toMatchObject({ previous: 0, current: 1 });

    expect(changes[2]).toMatchObject({
      previous: ["a"],
      current: ["a", "b"],
    });

    expect(changes[3]).toMatchObject({ previous: 1, current: null });
  });

  it("distinguishes an added null from an unchanged value", () => {
    expect(diffState({}, { empty: null })).toEqual([
      { path: "empty", previous: null, current: null },
    ]);

    expect(diffState({ empty: null }, { empty: null })).toEqual([]);
  });

  it("does not treat different null keys as equal", () => {
    expect(
      diffState({ a: null }, { b: null }).map((change) => change.path),
    ).toEqual(["a", "b"]);
  });

  it("returns no change for equal deep values", () => {
    expect(diffState({ a: { b: [1, 2] } }, { a: { b: [1, 2] } })).toEqual([]);
  });
});
