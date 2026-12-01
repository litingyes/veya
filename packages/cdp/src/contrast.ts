export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const colorPattern = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/;

export function parseColor(value: string) {
  const match = colorPattern.exec(value);

  if (!match) {
    return null;
  }

  const [, red, green, blue] = match;

  if (!red || !green || !blue) {
    return null;
  }

  return { r: Number(red), g: Number(green), b: Number(blue) };
}

function channel(value: number) {
  const scaled = value / 255;

  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Rgb) {
  return (
    0.2126 * channel(color.r) +
    0.7152 * channel(color.g) +
    0.0722 * channel(color.b)
  );
}

export function contrastRatio(first: Rgb, second: Rgb) {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
