import { type VisualReport } from "@veya/protocol";
import { Badge } from "@/components/ui/badge.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { hubUrl } from "./hub.ts";
import { Panel, PanelEmpty } from "./panel.tsx";

function format(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

function statusVariant(status: VisualReport["targets"][number]["status"]) {
  return status === "match" ? "secondary" : "destructive";
}

export function VisualPanel(props: { report: VisualReport | null }) {
  const report = props.report;

  if (!report) {
    return (
      <Panel title="Reference">
        <PanelEmpty
          title="No comparison"
          description="Call veya_visual with a reference URL to compare the page."
        />
      </Panel>
    );
  }

  const failing = report.targets.filter((target) => target.status !== "match");
  const tokens = report.tokens.changed.length + report.tokens.missing.length;

  return (
    <Panel
      title="Reference"
      action={
        <Badge
          variant={
            report.error
              ? "destructive"
              : report.ok
                ? "secondary"
                : "destructive"
          }
        >
          {report.error ? "error" : report.ok ? "match" : "differences"}
        </Badge>
      }
    >
      <div className="grid gap-3">
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Reference</dt>
          <dd className="truncate font-mono text-xs">{report.reference}</dd>
          <dt className="text-muted-foreground">Viewport</dt>
          <dd>
            {report.viewport.width}×{report.viewport.height}
          </dd>
          <dt className="text-muted-foreground">Compared</dt>
          <dd>{new Date(report.capturedAt).toLocaleTimeString()}</dd>
        </dl>
        {report.error ? (
          <p className="text-sm text-muted-foreground">
            {report.error.code}: {report.error.message}
          </p>
        ) : null}
        {failing.length > 0 ? (
          <ScrollArea className="h-72 pr-3">
            <ul className="grid gap-3">
              {failing.map((target) => (
                <li
                  key={target.target}
                  className="grid gap-1 border-l-2 border-border pl-3"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusVariant(target.status)}>
                      {target.status}
                    </Badge>
                    <span className="truncate font-mono text-[11px]">
                      {target.target}
                    </span>
                  </div>
                  {target.source ? (
                    <span className="truncate font-mono text-[11px] text-muted-foreground">
                      {target.source.file}:{target.source.line}
                    </span>
                  ) : null}
                  {target.differences.map((difference) => (
                    <span
                      key={`${difference.kind}-${difference.property}`}
                      className="text-xs text-muted-foreground"
                    >
                      {difference.kind} {difference.property}:{" "}
                      {format(difference.expected)} →{" "}
                      {format(difference.actual)}
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </ScrollArea>
        ) : null}
        {tokens > 0 ? (
          <>
            <Separator />
            <div className="grid gap-1">
              <span className="text-sm font-medium">Design tokens</span>
              {report.tokens.changed.map((token) => (
                <span
                  key={token.name}
                  className="font-mono text-[11px] text-muted-foreground"
                >
                  {token.name}: {token.expected} → {token.actual}
                </span>
              ))}
              {report.tokens.missing.map((name) => (
                <span
                  key={name}
                  className="font-mono text-[11px] text-muted-foreground"
                >
                  {name}: missing
                </span>
              ))}
            </div>
          </>
        ) : null}
        {report.artifacts ? (
          <>
            <Separator />
            <div className="flex flex-wrap gap-3 text-xs">
              <a
                href={`${hubUrl}/v1/artifacts/${report.artifacts.live}`}
                target="_blank"
                rel="noreferrer"
              >
                live screenshot
              </a>
              <a
                href={`${hubUrl}/v1/artifacts/${report.artifacts.reference}`}
                target="_blank"
                rel="noreferrer"
              >
                reference screenshot
              </a>
            </div>
          </>
        ) : null}
      </div>
    </Panel>
  );
}
