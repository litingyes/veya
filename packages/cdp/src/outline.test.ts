import { describe, expect, it } from "vite-plus/test";
import { outlineExpression, parseOutline } from "./outline.ts";

const node = {
  ref: "outline_1",
  tag: "button",
  role: "button",
  name: "Create project",
  selector: "#create",
  bounds: { x: 8, y: 8, width: 80, height: 24 },
  state: { visible: true },
};

describe("outline", () => {
  it("parses the nodes the page returned", () => {
    expect(parseOutline([node])).toEqual([node]);
  });

  it("drops malformed nodes instead of throwing", () => {
    expect(parseOutline([node, { ref: "" }, null])).toEqual([]);
  });

  it("bounds the element limit inside the expression", () => {
    expect(outlineExpression(999)).toContain(")(200)");
  });
});
