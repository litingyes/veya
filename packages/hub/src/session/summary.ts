import { type SessionSummary } from "../services.ts";
import { type SessionRecord } from "./session.ts";

export function summary(record: SessionRecord) {
  const runtime = record.session.channel.status.runtime;

  const value: SessionSummary = {
    id: record.session.id,
    url: record.session.url,
    route: record.session.route,
    mode: record.session.mode,
    origin: record.session.origin ?? "runtime",
    evidence: runtime ? "white-box" : "black-box",
    startedAt: record.session.startedAt,
    events: record.events.length,
    runtime,
    cdp: record.session.channel.status.cdp,
    replacedBy: record.replacedBy,
    ...(record.session.title ? { title: record.session.title } : {}),
  };

  return value;
}

export function routeOf(url: string) {
  try {
    const parsed = new URL(url);

    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.pathname || "/"
      : "/";
  } catch {
    return "/";
  }
}
