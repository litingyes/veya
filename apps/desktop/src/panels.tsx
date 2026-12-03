import {
  type ContextDocument,
  type EventEnvelope,
  type Signal,
  type Snapshot,
} from "@veya/protocol";
import { Badge } from "@/components/ui/badge.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Panel, PanelEmpty } from "./panel.tsx";

export interface SessionSummary {
  id: string;
  url: string;
  route: string;
  title?: string;
  mode: string;
  origin: "host" | "runtime";
  evidence: "black-box" | "white-box";
  events: number;
  runtime: boolean;
  cdp: boolean;
  replacedBy: string | null;
}

const severityVariants = {
  critical: "destructive",
  high: "default",
  medium: "secondary",
  low: "outline",
} as const;

export function LivePanel(props: {
  session: SessionSummary | null;
  snapshot: Snapshot | null;
}) {
  return (
    <Panel title="Session">
      {props.session ? (
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Route</dt>
          <dd className="truncate font-mono text-xs">{props.session.route}</dd>
          <dt className="text-muted-foreground">Mode</dt>
          <dd className="flex flex-wrap gap-1">
            <Badge variant="secondary">{props.session.mode}</Badge>
            <Badge
              variant={
                props.session.evidence === "white-box" ? "secondary" : "outline"
              }
            >
              {props.session.evidence}
            </Badge>
            <Badge variant="outline">{props.session.origin}</Badge>
          </dd>
          <dt className="text-muted-foreground">Channels</dt>
          <dd className="flex flex-wrap gap-1">
            <Badge variant={props.session.runtime ? "secondary" : "outline"}>
              runtime {props.session.runtime ? "on" : "off"}
            </Badge>
            <Badge variant={props.session.cdp ? "secondary" : "outline"}>
              cdp {props.session.cdp ? "on" : "off"}
            </Badge>
          </dd>
          <dt className="text-muted-foreground">Viewport</dt>
          <dd>
            {props.snapshot
              ? `${props.snapshot.viewport.width}×${props.snapshot.viewport.height}`
              : "—"}
          </dd>
          <dt className="text-muted-foreground">Events</dt>
          <dd>{props.session.events}</dd>
        </dl>
      ) : (
        <PanelEmpty
          title="No session"
          description="Open a url in the product window."
        />
      )}
    </Panel>
  );
}

export function TimelinePanel(props: { events: EventEnvelope[] }) {
  const recent = props.events.slice(-12).toReversed();

  return (
    <Panel title="Timeline">
      {recent.length === 0 ? (
        <PanelEmpty
          title="No events"
          description="No event has been recorded for this session."
        />
      ) : (
        <ScrollArea className="h-64 pr-3">
          <ol className="grid gap-3">
            {recent.map((event) => (
              <li
                key={event.id}
                className="grid gap-1 border-l-2 border-border pl-3"
              >
                <span className="font-mono text-xs">{event.type}</span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {event.traceId}
                </span>
              </li>
            ))}
          </ol>
        </ScrollArea>
      )}
    </Panel>
  );
}

export function InspectorPanel(props: { snapshot: Snapshot | null }) {
  const components = props.snapshot?.components ?? [];
  const outline = props.snapshot?.outline ?? [];

  if (components.length === 0 && outline.length > 0) {
    return (
      <Panel
        title="Page outline"
        action={<Badge variant="outline">{outline.length}</Badge>}
      >
        <ScrollArea className="h-72 pr-3">
          <ul className="divide-y divide-border">
            {outline.map((node) => (
              <li
                key={node.ref}
                className="grid gap-0.5 py-2 first:pt-0 last:pb-0"
              >
                <span className="text-sm">
                  {node.name ?? node.role}{" "}
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {node.role}
                  </span>
                </span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {node.selector}
                </span>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </Panel>
    );
  }

  return (
    <Panel title="Components">
      {components.length === 0 ? (
        <PanelEmpty
          title="No components"
          description="No runtime component and no page outline were captured."
        />
      ) : (
        <ScrollArea className="h-72 pr-3">
          <ul className="divide-y divide-border">
            {components.map((component) => (
              <li
                key={component.id}
                className="grid gap-0.5 py-2 first:pt-0 last:pb-0"
              >
                <span className="text-sm">
                  {component.name ?? component.type}
                </span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {component.source
                    ? `${component.source.file}:${component.source.line}`
                    : "no source"}
                </span>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
    </Panel>
  );
}

export function ContextPanel(props: { context: ContextDocument | null }) {
  const context = props.context;

  return (
    <Panel title="Agent context">
      {context ? (
        <div className="grid gap-3">
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Brief</dt>
            <dd>
              {context.baseline ? "baseline" : `diff since ${context.since}`}
            </dd>
            <dt className="text-muted-foreground">Budget</dt>
            <dd className="flex flex-wrap items-center gap-1.5">
              <span>
                {context.budget.usedBytes} / {context.budget.maxBytes} bytes
              </span>
              {context.budget.truncated ? (
                <Badge variant="destructive">truncated</Badge>
              ) : null}
            </dd>
            <dt className="text-muted-foreground">Cursor</dt>
            <dd className="truncate font-mono text-xs">{context.cursor}</dd>
          </dl>
          <Separator />
          <ScrollArea className="h-64 rounded-lg bg-muted/40">
            <pre className="p-3 font-mono text-[11px] leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
              {JSON.stringify(context, null, 2)}
            </pre>
          </ScrollArea>
        </div>
      ) : (
        <PanelEmpty
          title="No brief"
          description="No agent brief has been compiled for this session."
        />
      )}
    </Panel>
  );
}

export function SignalsPanel(props: { signals: Signal[] }) {
  const failing = props.signals.filter((signal) => signal.status === "fail");

  return (
    <Panel
      title="Signals"
      action={
        <Badge variant={failing.length > 0 ? "destructive" : "secondary"}>
          {failing.length} failing
        </Badge>
      }
    >
      {failing.length === 0 ? (
        <PanelEmpty
          title="No finding"
          description="No deterministic signal is failing."
        />
      ) : (
        <ul className="grid gap-4">
          {failing.map((signal) => (
            <li key={signal.id} className="grid gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={severityVariants[signal.severity]}>
                  {signal.severity}
                </Badge>
                <span className="font-mono text-xs">{signal.rule}</span>
                <span className="text-sm font-medium">{signal.title}</span>
              </div>
              <p className="text-sm text-muted-foreground">{signal.summary}</p>
              <p className="text-xs text-muted-foreground">{signal.fixHint}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
