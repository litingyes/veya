import { type EventEnvelope, type Signal, type Snapshot } from "@veya/protocol";

export interface SessionSummary {
  id: string;
  url: string;
  route: string;
  events: number;
  runtime: boolean;
  cdp: boolean;
  replacedBy: string | null;
}

export function LivePanel(props: {
  session: SessionSummary | null;
  snapshot: Snapshot | null;
}) {
  return (
    <section className="panel">
      <h2>Session</h2>
      {props.session ? (
        <dl className="facts">
          <dt>Route</dt>
          <dd>{props.session.route}</dd>
          <dt>Channels</dt>
          <dd>
            runtime {props.session.runtime ? "on" : "off"} · cdp{" "}
            {props.session.cdp ? "on" : "off"}
          </dd>
          <dt>Viewport</dt>
          <dd>
            {props.snapshot
              ? `${props.snapshot.viewport.width}×${props.snapshot.viewport.height}`
              : "—"}
          </dd>
          <dt>Events</dt>
          <dd>{props.session.events}</dd>
        </dl>
      ) : (
        <p className="muted">
          No product session yet. Open a url in the product window.
        </p>
      )}
    </section>
  );
}

export function TimelinePanel(props: { events: EventEnvelope[] }) {
  const recent = props.events.slice(-12).toReversed();

  return (
    <section className="panel">
      <h2>Timeline</h2>
      {recent.length === 0 ? (
        <p className="muted">No events recorded.</p>
      ) : (
        <ol className="timeline">
          {recent.map((event) => (
            <li key={event.id}>
              <span className="type">{event.type}</span>
              <span className="trace">{event.traceId}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function InspectorPanel(props: { snapshot: Snapshot | null }) {
  const components = props.snapshot?.components ?? [];

  return (
    <section className="panel">
      <h2>Components</h2>
      {components.length === 0 ? (
        <p className="muted">No components reported.</p>
      ) : (
        <ul className="components">
          {components.map((component) => (
            <li key={component.id}>
              <strong>{component.name ?? component.type}</strong>
              <span className="source">
                {component.source
                  ? `${component.source.file}:${component.source.line}`
                  : "no source"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ContextPanel(props: { snapshot: Snapshot | null }) {
  return (
    <section className="panel">
      <h2>Agent context</h2>
      <pre className="context">
        {props.snapshot
          ? JSON.stringify(
              {
                route: props.snapshot.route,
                channel: props.snapshot.channel,
                components: props.snapshot.components.length,
                state: props.snapshot.state,
                diagnostics: props.snapshot.diagnostics,
              },
              null,
              2,
            )
          : "{}"}
      </pre>
    </section>
  );
}

export function SignalsPanel(props: { signals: Signal[] }) {
  const failing = props.signals.filter((signal) => signal.status === "fail");

  return (
    <section className="panel">
      <h2>Signals ({failing.length} failing)</h2>
      {failing.length === 0 ? (
        <p className="muted">No deterministic finding.</p>
      ) : (
        <ul className="signals">
          {failing.map((signal) => (
            <li key={signal.id} data-severity={signal.severity}>
              <strong>
                {signal.rule} · {signal.title}
              </strong>
              <span>{signal.summary}</span>
              <span className="hint">{signal.fixHint}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
