import { type EventEnvelope } from "@veya/protocol";
import { type EventQuery } from "../services.ts";
import { type SessionRecord } from "../session/session.ts";

export function filterEvents(events: EventEnvelope[], query: EventQuery) {
  const since = query.since;
  let selected = events;

  if (since !== undefined) {
    selected = selected.filter((event) => event.seq > since);
  }

  if (query.type) {
    selected = selected.filter((event) => event.type === query.type);
  }

  if (query.trace) {
    selected = selected.filter((event) => event.traceId === query.trace);
  }

  if (query.limit !== undefined && selected.length > query.limit) {
    selected = selected.slice(selected.length - query.limit);
  }

  return selected;
}

export function scopedEvents(
  record: SessionRecord,
  scope: { traceId: string; fromIndex: number },
) {
  return record.events
    .slice(scope.fromIndex)
    .filter((event) => scope.traceId === "" || event.traceId === scope.traceId);
}
