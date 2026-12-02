import {
  type ContextDocument,
  type EventEnvelope,
  type Signal,
  type Snapshot,
} from "@veya/protocol";

export interface SessionSummary {
  id: string;
  url: string;
  route: string;
  mode: string;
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
          <dt>Mode</dt>
          <dd>{props.session.mode}</dd>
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

export function ContextPanel(props: { context: ContextDocument | null }) {
  const context = props.context;

  if (!context) {
    return (
      <section className="panel">
        <h2>Agent context</h2>
        <p className="muted">No agent brief yet.</p>
      </section>
    );
  }

  const brief = context.baseline ? "baseline" : `diff since ${context.since}`;

  return (
    <section className="panel">
      <h2>Agent context</h2>
      <dl className="facts">
        <dt>Brief</dt>
        <dd>{brief}</dd>
        <dt>Budget</dt>
        <dd>
          {context.budget.usedBytes} / {context.budget.maxBytes} bytes
          {context.budget.truncated ? " · truncated" : ""}
        </dd>
        <dt>Cursor</dt>
        <dd>{context.cursor}</dd>
      </dl>
      <pre className="context">{JSON.stringify(context, null, 2)}</pre>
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
