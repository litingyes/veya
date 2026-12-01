export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function boxCenter(box: Bounds) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

export function decodeBase64(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}
