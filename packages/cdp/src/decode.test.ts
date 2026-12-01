import { describe, expect, it } from "vite-plus/test";
import { boxCenter, decodeBase64 } from "./decode.ts";

describe("cdp decode", () => {
  it("decodes a base64 png header", () => {
    const bytes = decodeBase64("iVBORw0KGgo=");

    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it("finds the center of a box", () => {
    expect(boxCenter({ x: 10, y: 20, width: 100, height: 40 })).toEqual({
      x: 60,
      y: 40,
    });
  });
});
