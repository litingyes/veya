import { outlineExpression, parseOutline, type CdpClient } from "@veya/cdp";
import {
  type Diagnostics,
  type EventType,
  type JsonObject,
  type OutlineNode,
  type Viewport,
} from "@veya/protocol";

export interface PagePatch {
  url?: string;
  route?: string;
  title?: string;
  viewport?: Viewport;
  outline?: OutlineNode[];
  diagnostics?: Diagnostics;
  reason?: string;
}

export interface PageSink {
  event(type: EventType, payload: JsonObject, traceId?: string): void;
  page(patch: PagePatch): void;
}

interface Entry {
  url: string;
  method: string;
  start: number;
  resourceType?: string;
  status?: number;
}

function record(value: unknown) {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function routeOf(url: string) {
  try {
    const parsed = new URL(url);

    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.pathname || "/"
      : "/";
  } catch {
    return "/";
  }
}

function ignored(url: string) {
  return (
    url.startsWith("data:") ||
    url.startsWith("blob:") ||
    url.startsWith("devtools:")
  );
}

function consoleText(params: Record<string, unknown>) {
  const args = Array.isArray(params.args) ? params.args : [];

  return args
    .map((argument) => {
      const value = record(argument);

      if (!value) {
        return "";
      }

      if (typeof value.value === "string") {
        return value.value;
      }

      if ("value" in value) {
        return JSON.stringify(value.value);
      }

      return text(value.description);
    })
    .filter(Boolean)
    .join(" ")
    .slice(0, 500);
}

export function createPageRecorder(options: {
  cdp: CdpClient;
  now?: () => number;
  slowMs?: number;
}) {
  const { cdp } = options;
  const now = options.now ?? (() => Date.now());
  const slowMs = options.slowMs ?? 1_000;
  const requests = new Map<string, Entry>();
  const failed: Diagnostics["failedRequests"] = [];
  const slow: Diagnostics["slowRequests"] = [];
  const errors: Diagnostics["errors"] = [];
  let consoleErrors = 0;
  let sink: PageSink | null = null;
  let url = "";
  let title = "";
  let viewport: Viewport | undefined;
  let outline: OutlineNode[] = [];
  let traceId = "";
  let traceSeq = 0;
  const stops: (() => void)[] = [];

  const diagnostics = () => ({
    errors: [...errors],
    consoleErrors,
    failedRequests: [...failed],
    slowRequests: [...slow],
    pendingRequests: requests.size,
  });

  const push = () => {
    if (!sink) {
      return;
    }

    sink.page({
      diagnostics: diagnostics(),
      ...(url ? { url } : {}),
      ...(url ? { route: routeOf(url) } : {}),
      ...(title ? { title } : {}),
      ...(viewport ? { viewport } : {}),
      ...(outline.length > 0 ? { outline } : {}),
    });
  };

  const emit = (type: EventType, payload: JsonObject) => {
    sink?.event(type, payload, traceId || undefined);
  };

  const beginTrace = () => {
    traceSeq += 1;

    traceId = `trc_${traceSeq}`;

    return traceId;
  };

  const capture = async () => {
    const value = await cdp.evaluate(outlineExpression());

    const pageTitle = await cdp.evaluate("document.title");

    const metrics = await cdp.evaluate(
      `({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1, url: location.href })`,
    );

    const meta = record(metrics);

    outline = parseOutline(value);

    if (typeof pageTitle === "string") {
      title = pageTitle;
    }

    if (
      meta &&
      typeof meta.width === "number" &&
      typeof meta.height === "number" &&
      typeof meta.dpr === "number"
    ) {
      viewport = {
        width: Math.max(1, Math.round(meta.width)),
        height: Math.max(1, Math.round(meta.height)),
        dpr: meta.dpr > 0 ? meta.dpr : 1,
      };
    }

    if (meta && typeof meta.url === "string" && meta.url) {
      url = meta.url;
    }

    push();
  };

  const onNetwork = (method: string) => (params: Record<string, unknown>) => {
    if (method === "Network.requestWillBeSent") {
      const request = record(params.request);
      const requestUrl = text(request?.url);
      const requestId = text(params.requestId);

      if (!requestId || !requestUrl || ignored(requestUrl)) {
        return;
      }

      const entry: Entry = {
        url: requestUrl,
        method: text(request?.method) || "GET",
        start: now(),
        ...(typeof params.type === "string"
          ? { resourceType: params.type }
          : {}),
      };

      requests.set(requestId, entry);

      emit("network.request.started", {
        requestId,
        method: entry.method,
        url: entry.url,
        ...(entry.resourceType ? { resourceType: entry.resourceType } : {}),
      });

      return;
    }

    if (method === "Network.responseReceived") {
      const requestId = text(params.requestId);
      const response = record(params.response);
      const entry = requests.get(requestId);

      if (entry && typeof response?.status === "number") {
        entry.status = response.status;
      }

      return;
    }

    if (method === "Network.loadingFinished") {
      const requestId = text(params.requestId);
      const entry = requests.get(requestId);

      if (!entry) {
        return;
      }

      requests.delete(requestId);

      const durationMs = Math.max(0, now() - entry.start);
      const status = entry.status ?? 0;

      if (status >= 400) {
        failed.push({
          requestId,
          url: entry.url,
          method: entry.method,
          status,
          durationMs,
        });

        if (failed.length > 20) {
          failed.shift();
        }

        push();
      } else if (durationMs > slowMs) {
        slow.push({
          requestId,
          url: entry.url,
          method: entry.method,
          status,
          durationMs,
        });

        if (slow.length > 20) {
          slow.shift();
        }

        push();
      }

      emit("network.request.completed", {
        requestId,
        method: entry.method,
        url: entry.url,
        status,
        durationMs,
      });

      return;
    }

    if (method === "Network.loadingFailed") {
      const requestId = text(params.requestId);
      const entry = requests.get(requestId);

      if (!entry) {
        return;
      }

      requests.delete(requestId);

      const durationMs = Math.max(0, now() - entry.start);
      const message = text(params.errorText) || "Request failed";

      failed.push({
        requestId,
        url: entry.url,
        method: entry.method,
        durationMs,
        message,
      });

      if (failed.length > 20) {
        failed.shift();
      }

      push();

      emit("network.request.failed", {
        requestId,
        method: entry.method,
        url: entry.url,
        message,
        durationMs,
      });
    }
  };

  const onConsole = (params: Record<string, unknown>) => {
    const level = text(params.type) || "log";

    if (level !== "error" && level !== "assert") {
      return;
    }

    const message = consoleText(params) || "Console error";

    consoleErrors += 1;

    push();

    emit("error.console", { level: "error", message });
  };

  const onException = (params: Record<string, unknown>) => {
    const details = record(params.exceptionDetails);
    const exception = record(details?.exception);

    const message =
      text(exception?.description) ||
      text(details?.text) ||
      "Uncaught exception";

    errors.push({ message, t: now() });

    if (errors.length > 20) {
      errors.shift();
    }

    push();

    emit("error.uncaught", {
      message,
      ...(text(exception?.description)
        ? { stack: text(exception?.description) }
        : {}),
    });
  };

  const onNavigated = (params: Record<string, unknown>) => {
    const frame = record(params.frame);
    const next = text(frame?.url);

    if (!next || ignored(next)) {
      return;
    }

    const from = url;

    url = next;

    if (from && from !== next) {
      emit("navigation.committed", { from, to: next });
    }
  };

  const onSameDocument = (params: Record<string, unknown>) => {
    const next = text(params.url);

    if (!next || ignored(next)) {
      return;
    }

    const from = url;

    url = next;

    if (from && from !== next) {
      emit("navigation.committed", { from, to: next });
    }

    void capture();
  };

  const start = (pageSink: PageSink) => {
    sink = pageSink;

    stops.push(
      cdp.on(
        "Network.requestWillBeSent",
        onNetwork("Network.requestWillBeSent"),
      ),
      cdp.on("Network.responseReceived", onNetwork("Network.responseReceived")),
      cdp.on("Network.loadingFinished", onNetwork("Network.loadingFinished")),
      cdp.on("Network.loadingFailed", onNetwork("Network.loadingFailed")),
      cdp.on("Runtime.consoleAPICalled", onConsole),
      cdp.on("Runtime.exceptionThrown", onException),
      cdp.on("Page.frameNavigated", onNavigated),
      cdp.on("Page.navigatedWithinDocument", onSameDocument),
      cdp.on("Page.loadEventFired", () => {
        void capture();
      }),
      cdp.on("cdp.detached", (params) => {
        sink?.event("cdp.detached", {
          reason: text(params.reason) || "closed",
        });
      }),
    );
  };

  const stop = () => {
    for (const unsubscribe of stops) {
      unsubscribe();
    }

    stops.length = 0;

    sink = null;
  };

  return { start, stop, capture, diagnostics, beginTrace };
}
