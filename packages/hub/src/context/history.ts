import { type Snapshot } from "@veya/protocol";

export interface ContextPoint {
  cursor: string;
  seq: number;
  capturedAt: number;
  snapshot: Snapshot;
}

export function createHistory(options: { sessionId: string; limit?: number }) {
  const points: ContextPoint[] = [];
  const size = Math.max(1, Math.trunc(options.limit ?? 32));
  let next = 0;

  const add = (snapshot: Snapshot, seq: number) => {
    next += 1;

    const point: ContextPoint = {
      cursor: `ctx_${options.sessionId}_${next}`,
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

export type ContextHistory = ReturnType<typeof createHistory>;
