import { useEffect, useState } from "react";
import {
  type ContextDocument,
  type EventEnvelope,
  type Snapshot,
} from "@veya/protocol";
import { getContext, getDetail, getEvents, getSessions } from "./hub.ts";
import {
  ContextPanel,
  InspectorPanel,
  LivePanel,
  SignalsPanel,
  TimelinePanel,
  type SessionSummary,
} from "./panels.tsx";

export function App() {
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [events, setEvents] = useState<EventEnvelope[]>([]);
  const [context, setContext] = useState<ContextDocument | null>(null);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      const sessions = await getSessions();

      if (cancelled) {
        return;
      }

      const active =
        sessions.sessions.findLast((entry) => entry.replacedBy === null) ??
        null;

      setSession(active);

      if (!active) {
        return;
      }

      const [detail, stream, brief] = await Promise.all([
        getDetail(active.id),
        getEvents(active.id),
        getContext(active.id),
      ]);

      if (cancelled) {
        return;
      }

      setSnapshot(detail.snapshot);

      setEvents(stream.events);

      setContext(brief.context);
    };

    void tick();

    const timer = setInterval(() => {
      void tick();
    }, 1_000);

    return () => {
      cancelled = true;

      clearInterval(timer);
    };
  }, []);

  return (
    <main className="console">
      <header>
        <h1>Veya</h1>
        <p className="muted">
          The environment where an agent can see what its product does.
        </p>
      </header>
      <div className="columns">
        <div className="column">
          <LivePanel session={session} snapshot={snapshot} />
          <TimelinePanel events={events} />
        </div>
        <div className="column">
          <InspectorPanel snapshot={snapshot} />
          <ContextPanel context={context} />
        </div>
        <div className="column">
          <SignalsPanel signals={context?.signals ?? []} />
        </div>
      </div>
    </main>
  );
}
