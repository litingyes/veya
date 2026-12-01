import { describe, expect, it } from "vite-plus/test";
import { contrastRatio, parseColor, relativeLuminance } from "./contrast.ts";

const black = { r: 0, g: 0, b: 0 };
const white = { r: 255, g: 255, b: 255 };

describe("contrast", () => {
  it("reads rgb and rgba values", () => {
    expect(parseColor("rgb(255, 255, 255)")).toEqual(white);

    expect(parseColor("rgba(17, 19, 26, 0.5)")).toEqual({
      r: 17,
      g: 19,
      b: 26,
    });

    expect(parseColor("not-a-colour")).toBeNull();
  });

  it("computes the luminance of black and white", () => {
    expect(relativeLuminance(black)).toBe(0);
    expect(relativeLuminance(white)).toBeCloseTo(1, 5);
  });

  it("rates black on white at the maximum ratio", () => {
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
  });

  it("rates grey on white below the AA threshold", () => {
    const grey = parseColor("rgb(153, 153, 153)");

    expect(grey).not.toBeNull();
    expect(contrastRatio(grey ?? black, white)).toBeLessThan(4.5);
  });
});
