import { describe, expect, it } from "vite-plus/test";
import { type ComponentNode } from "@veya/protocol";
import { projectComponents, stateEntries } from "./project.ts";

const tree: ComponentNode[] = [
  {
    id: "dashboard",
    type: "Dashboard",
    name: "Dashboard",
    status: "mounted",
    visible: true,
    source: { file: "src/App.tsx", line: 10 },
    bounds: { x: 0, y: 0, width: 100, height: 100 },
    props: { secret: true },
    children: [
      {
        id: "dashboard.revenue",
        type: "RevenueChart",
        purpose: "Show the revenue trend",
        role: "content",
        status: "mounted",
        visible: true,
        dataStatus: "loading",
        source: null,
      },
    ],
  },
];

describe("context projection", () => {
  it("flattens components with parent ids and drops heavy fields", () => {
    const projected = projectComponents(tree);

    expect(projected).toHaveLength(2);

    expect(projected[0]).toMatchObject({
      id: "dashboard",
      source: { file: "src/App.tsx", line: 10 },
    });

    expect(projected[1]).toMatchObject({
      id: "dashboard.revenue",
      parentId: "dashboard",
      dataStatus: "loading",
      source: null,
    });

    expect(projected[0]).not.toHaveProperty("bounds");
    expect(projected[0]).not.toHaveProperty("props");
    expect(projected[0]).not.toHaveProperty("children");
  });

  it("sorts state entries by key", () => {
    const keys = stateEntries({ zebra: 1, alpha: 2 }).map(([key]) => key);

    expect(keys).toEqual(["alpha", "zebra"]);
  });
});
