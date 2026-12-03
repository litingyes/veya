import { describe, expect, it } from "vite-plus/test";
import { type OutlineNode } from "@veya/protocol";
import { compileContext } from "./compile.ts";
import { makeInput, makeSnapshot } from "./fixtures.test-utils.ts";

const button: OutlineNode = {
  ref: "outline_1",
  tag: "button",
  role: "button",
  name: "Create project",
  selector: "#create",
  bounds: { x: 8, y: 8, width: 80, height: 24 },
  state: { visible: true },
};

function blackBox(overrides: Parameters<typeof makeSnapshot>[0] = {}) {
  return makeSnapshot({
    channel: { runtime: false, cdp: true },
    components: [],
    state: {},
    outline: [button],
    ...overrides,
  });
}

describe("context capabilities", () => {
  it("keeps the outline for a black-box session", () => {
    const document = compileContext(makeInput({ snapshot: blackBox() }));

    expect(document.capabilities).toEqual({
      evidence: "black-box",
      runtime: false,
      cdp: true,
      components: false,
      state: false,
      source: false,
      outline: true,
    });

    if (!document.baseline) {
      throw new Error("Expected a baseline");
    }

    expect(document.outline).toEqual([button]);
    expect(document.omitted.outline).toBe(0);
  });

  it("drops the host outline once the runtime has upgraded the session", () => {
    const document = compileContext(
      makeInput({
        snapshot: makeSnapshot({
          channel: { runtime: true, cdp: true },
          components: [
            {
              id: "dashboard.revenue",
              type: "RevenueChart",
              status: "mounted",
              visible: true,
              source: { file: "src/App.tsx", line: 38 },
            },
          ],
          outline: [button],
        }),
      }),
    );

    expect(document.capabilities.evidence).toBe("white-box");
    expect(document.capabilities.outline).toBe(false);

    if (!document.baseline) {
      throw new Error("Expected a baseline");
    }

    expect(document.outline).toBeUndefined();
    expect(document.components).toHaveLength(1);
  });

  it("counts outline nodes it had to leave out", () => {
    const outline = Array.from({ length: 80 }, (_, index) => ({
      ...button,
      ref: `outline_${index + 1}`,
      name: `Control ${index + 1}`,
    }));

    const document = compileContext(
      makeInput({ snapshot: blackBox({ outline }), maxBytes: 1_024 }),
    );

    expect(document.omitted.outline).toBeGreaterThan(0);

    expect(Buffer.byteLength(JSON.stringify(document))).toBeLessThanOrEqual(
      1_024,
    );
  });
});
