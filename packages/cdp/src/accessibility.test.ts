import { describe, expect, it } from "vite-plus/test";
import { interactiveWithoutName } from "./accessibility.ts";

describe("accessibility tree", () => {
  it("finds interactive nodes without a name", () => {
    const unnamed = interactiveWithoutName([
      { role: "button", name: "" },
      { role: "button", name: "Create project" },
      { role: "heading", name: "" },
      { role: "link", name: "   " },
    ]);

    expect(unnamed).toEqual([
      { role: "button", name: "" },
      { role: "link", name: "   " },
    ]);
  });

  it("returns nothing when every control is named", () => {
    expect(
      interactiveWithoutName([{ role: "textbox", name: "Project name" }]),
    ).toEqual([]);
  });
});
