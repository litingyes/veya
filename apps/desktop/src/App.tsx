import { useEffect, useState } from "react";
import {
  type ContextDocument,
  type EventEnvelope,
  type Snapshot,
  type VisualReport,
} from "@veya/protocol";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { getContext, getDetail, getEvents, getSessions } from "./hub.ts";
import {
  ContextPanel,
  InspectorPanel,
  LivePanel,
  SignalsPanel,
  TimelinePanel,
  type SessionSummary,
} from "./panels.tsx";
import { VisualPanel } from "./visual-panel.tsx";

export function App() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [events, setEvents] = useState<EventEnvelope[]>([]);
  const [context, setContext] = useState<ContextDocument | null>(null);
  const [visual, setVisual] = useState<VisualReport | null>(null);
  const [target, setTarget] = useState("");
  const [targetError, setTargetError] = useState("");

  const [cli, setCli] = useState<{
    path: string;
    onPath: boolean;
  } | null>(null);

  useEffect(() => {
    void window.veyaShell?.cli().then(setCli);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      const list = await getSessions();

      if (cancelled) {
        return;
      }

      const live = list.sessions.filter((entry) => entry.replacedBy === null);

      const active =
        live.find((entry) => entry.id === selectedId) ??
        live.findLast((entry) => entry.mode === "human") ??
        live.at(-1) ??
        null;

      setSessions(live);

      setSession(active);

      if (active && active.id !== selectedId) {
        setSelectedId(active.id);
      }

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

      setVisual(detail.visual);
    };

    void tick();

    const timer = setInterval(() => {
      void tick();
    }, 1_000);

    return () => {
      cancelled = true;

      clearInterval(timer);
    };
  }, [selectedId]);

  const options = sessions.map((entry) => ({
    value: entry.id,
    label: `${entry.mode} · ${entry.evidence} · ${entry.route}`,
  }));

  const value = options.some((option) => option.value === selectedId)
    ? selectedId
    : null;

  return (
    <main className="min-h-svh bg-background text-foreground">
      <div className="mx-auto grid w-full max-w-[1600px] gap-6 p-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid gap-1">
            <h1 className="text-xl font-semibold tracking-tight">Veya</h1>
            <p className="text-sm text-muted-foreground">
              The environment where an agent can see what its product does.
            </p>
            <form
              className="mt-3 flex flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();

                const shell = window.veyaShell;

                if (!shell || !target.trim()) {
                  return;
                }

                void (async () => {
                  const result = await shell.openTarget(target.trim());

                  setTargetError(
                    result.ok ? "" : (result.error ?? "Could not open the URL"),
                  );
                })();
              }}
            >
              <input
                aria-label="Target URL"
                className="h-9 w-full max-w-md rounded-md border border-input bg-background px-3 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onChange={(event) => setTarget(event.target.value)}
                placeholder="http://127.0.0.1:5173"
                value={target}
              />
              <button
                className="h-9 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                type="submit"
              >
                Open
              </button>
            </form>
            {targetError ? (
              <p className="text-xs text-destructive">{targetError}</p>
            ) : null}
            {cli ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                CLI {cli.onPath ? `${cli.path} on PATH` : cli.path}
              </p>
            ) : null}
          </div>
          {sessions.length > 0 ? (
            <div className="grid w-full max-w-80 gap-1.5 sm:w-auto">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Session
              </span>
              <Select
                items={options}
                value={value}
                onValueChange={(next) =>
                  setSelectedId(typeof next === "string" ? next : null)
                }
              >
                <SelectTrigger aria-label="Session" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </header>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className="grid gap-4">
            <LivePanel session={session} snapshot={snapshot} />
            <TimelinePanel events={events} />
          </div>
          <div className="grid gap-4">
            <InspectorPanel snapshot={snapshot} />
            <ContextPanel context={context} />
          </div>
          <div className="grid gap-4">
            <SignalsPanel signals={context?.signals ?? []} />
            <VisualPanel report={visual} />
          </div>
        </div>
      </div>
    </main>
  );
}
