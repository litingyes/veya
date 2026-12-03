import { type EventEnvelope } from "@veya/protocol";
import { createBus, type EmitInput } from "./bus/bus.ts";
import { createDiagnostics } from "./diagnostics/diagnostics.ts";
import { createRegistry, type NodeMeta } from "./dom/registry.ts";
import { observeErrors } from "./errors/errors.ts";
import { createIds, createSessionId } from "./ids.ts";
import { observeNetwork } from "./network/network.ts";
import { type RuntimeOptions } from "./options.ts";
import { buildSnapshot } from "./snapshot/snapshot.ts";
import { createState } from "./state/state.ts";
import { createTracer } from "./trace/trace.ts";
import { createTransport } from "./transport/transport.ts";

function windowMode(scope: Window) {
  const kind = (scope as Window & { veyaWindow?: { kind?: unknown } })
    .veyaWindow?.kind;

  return kind === "agent" || kind === "managed" ? kind : "human";
}

function hostSessionId(scope: Window) {
  const value = (scope as Window & { veyaWindow?: { sessionId?: unknown } })
    .veyaWindow?.sessionId;

  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function isReferenceWindow(scope: Window) {
  return (
    (scope as Window & { veyaWindow?: { kind?: unknown } }).veyaWindow?.kind ===
    "reference"
  );
}

function ownerOf(event: Event) {
  const element =
    event.target instanceof Element
      ? event.target.closest("[data-veya-id]")
      : null;

  return element?.getAttribute("data-veya-id") ?? null;
}

function kindOf(event: Event) {
  if (event.type === "submit") {
    return "submit";
  }

  return event.type === "change" ? "input" : "click";
}

export function createRuntime(options: RuntimeOptions = {}) {
  const scope = options.window ?? window;
  const now = options.now ?? (() => Date.now());

  const sessionId =
    options.sessionId ?? hostSessionId(scope) ?? createSessionId();

  const tracer = createTracer({
    nextId: createIds("trc"),
    now,
    idleMs: options.traceIdleMs ?? 2_000,
  });

  const registry = createRegistry();

  const diagnostics = createDiagnostics({
    now,
    slowRequestMs: options.slowRequestMs,
  });

  const bus = createBus({
    sessionId,
    bufferSize: options.bufferSize ?? 5_000,
    nextId: createIds("evt"),
    now,
    trace: () => tracer.current(),
  });

  let transport: ReturnType<typeof createTransport> | null = null;
  let lastTraceId = "";
  let network: ReturnType<typeof observeNetwork> | null = null;
  let stopErrors: (() => void) | null = null;
  let started = false;

  const pushSnapshot = () => {
    transport?.send({ op: "snapshot", snapshot: inspect() });
  };

  const emit = (input: EmitInput) => {
    const envelope = bus.emit(input);

    diagnostics.record(envelope);

    transport?.send({ op: "event", sessionId, event: envelope });

    if (
      envelope.type === "state.changed" ||
      envelope.type === "network.request.completed" ||
      envelope.type === "network.request.failed" ||
      envelope.type === "error.uncaught" ||
      envelope.type === "error.console"
    ) {
      pushSnapshot();
    }

    return envelope;
  };

  const state = createState({
    onChange: (change) => {
      emit({
        type: "state.changed",
        payload: {
          id: change.id,
          path: change.path,
          previous: change.previous,
          current: change.current,
        },
      });
    },
  });

  const viewport = () => ({
    width: scope.innerWidth,
    height: scope.innerHeight,
    dpr: scope.devicePixelRatio || 1,
  });

  const handleCommand = (raw: string) => {
    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }

    if (typeof parsed !== "object" || parsed === null) {
      return;
    }

    const message = Object.fromEntries(Object.entries(parsed));

    if (message.op !== "action.click") {
      return;
    }

    const target = typeof message.target === "string" ? message.target : "";

    const commandId =
      typeof message.commandId === "string" ? message.commandId : "";

    const element = target
      ? scope.document.querySelector(`[data-veya-id="${target}"]`)
      : null;

    if (!(element instanceof HTMLElement)) {
      transport?.send({ op: "action.done", commandId, traceId: "" });

      return;
    }

    lastTraceId = "";

    element.click();

    transport?.send({ op: "action.done", commandId, traceId: lastTraceId });
  };

  const onInteract = (event: Event) => {
    const trace = tracer.begin();

    lastTraceId = trace.traceId;

    const componentId = ownerOf(event);
    const element = event.target instanceof Element ? event.target : null;
    const label = (element?.textContent ?? "").trim().slice(0, 80);

    emit({
      type: "interaction.started",
      traceId: trace.traceId,
      spanId: trace.spanId,
      payload: {
        kind: kindOf(event),
        componentId,
        tag: element?.tagName.toLowerCase() ?? null,
        label: label || null,
      },
    });

    setTimeout(() => {
      emit({
        type: "interaction.completed",
        traceId: trace.traceId,
        payload: {
          componentId,
          durationMs: Math.max(0, now() - trace.startedAt),
          outcome: "ok",
        },
      });
    }, 0);
  };

  const start = () => {
    if (started) {
      return;
    }

    started = true;

    if (isReferenceWindow(scope)) {
      return;
    }

    if (options.hubUrl) {
      transport = createTransport({
        url: options.hubUrl,
        onMessage: handleCommand,
      });

      transport.send({
        op: "hello",
        session: {
          id: sessionId,
          url: scope.location.href,
          route: scope.location.pathname,
          title: scope.document.title || undefined,
          mode: options.mode ?? windowMode(scope),
          channel: { status: { runtime: true, cdp: false } },
          viewport: viewport(),
          startedAt: now(),
        },
      });

      pushSnapshot();
    }

    stopErrors = observeErrors(
      scope,
      (report) => {
        emit({
          type: report.kind === "console" ? "error.console" : "error.uncaught",
          payload: {
            kind: report.kind,
            message: report.message,
            stack: report.stack ?? null,
            componentId: report.componentId ?? null,
            level: "error",
          },
        });
      },
      () => {
        const active = scope.document.activeElement;

        const componentId = active
          ?.closest("[data-veya-id]")
          ?.getAttribute("data-veya-id");

        return componentId ? { componentId } : {};
      },
    );

    network = observeNetwork({
      nextId: createIds("req"),
      now,
      onStart: (input) => {
        emit({
          type: "network.request.started",
          payload: { ...input, resourceType: "fetch" },
        });
      },
      onEnd: (input) => {
        emit({
          type:
            input.status === undefined
              ? "network.request.failed"
              : "network.request.completed",
          payload: { ...input, message: input.message ?? null },
        });
      },
    });

    scope.addEventListener("click", onInteract, true);

    scope.addEventListener("submit", onInteract, true);

    scope.addEventListener("change", onInteract, true);

    emit({
      type: "session.hello",
      payload: {
        appName: options.appName ?? null,
        framework: options.framework ?? null,
        route: scope.location.pathname,
        viewport: viewport(),
      },
    });
  };

  const stop = () => {
    if (!started) {
      return;
    }

    started = false;

    scope.removeEventListener("click", onInteract, true);

    scope.removeEventListener("submit", onInteract, true);

    scope.removeEventListener("change", onInteract, true);

    stopErrors?.();

    network?.restore();

    transport?.close();

    stopErrors = null;

    network = null;

    transport = null;
  };

  const inspect = () =>
    buildSnapshot({
      sessionId,
      capturedAt: now(),
      url: scope.location.href,
      route: scope.location.pathname,
      viewport: viewport(),
      components: registry.tree(),
      state: state.all(),
      diagnostics: diagnostics.snapshot(),
      channel: { runtime: true, cdp: false },
    });

  return {
    sessionId,
    start,
    stop,
    inspect,
    events: (since?: number) => bus.events(since),
    subscribe: (listener: (event: EventEnvelope) => void) =>
      bus.subscribe(listener),
    diagnostics: () => diagnostics.snapshot(),
    setState: (id: string, value: unknown) => state.set(id, value),
    state: () => state.all(),
    registerNode: (meta: NodeMeta, element: Element) =>
      registry.register(meta, element),
    unregisterNode: (id: string) => registry.unregister(id),
    emit,
  };
}

export type VeyaRuntime = ReturnType<typeof createRuntime>;
