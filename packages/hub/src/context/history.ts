import { type Snapshot } from "@veya/protocol";

export interface ContextPoint {
  cursor: string;
  seq: number;
  capturedAt: number;
  snapshot: Snapshot;
}

export function createHistory(limit = 32) {
  const points: ContextPoint[] = [];
  const size = Math.max(1, Math.trunc(limit));
  let next = 0;

  const add = (snapshot: Snapshot, seq: number) => {
    next += 1;

    const point: ContextPoint = {
      cursor: `ctx_${next}`,
      seq,
      capturedAt: snapshot.capturedAt,
      snapshot,
    };

    points.push(point);

    if (points.length > size) {
      points.splice(0, points.length - size);
    }

    return point;
  };

  const latest = () => points.at(-1) ?? null;

  const find = (cursor: string) =>
    points.find((point) => point.cursor === cursor) ?? null;

  return { add, latest, find };
}
