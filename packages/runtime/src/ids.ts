export function createIds(prefix: string) {
  let seq = 0;

  return () => {
    seq += 1;

    return `${prefix}_${seq.toString(36)}`;
  };
}
