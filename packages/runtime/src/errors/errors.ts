import { type SourceRef } from "@veya/protocol";

export interface ErrorReport {
  kind: "uncaught" | "rejection" | "console";
  message: string;
  stack?: string;
  componentId?: string;
  source?: SourceRef | null;
}

export interface ErrorContext {
  componentId?: string;
  source?: SourceRef | null;
}

function describe(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value instanceof Error) {
    return value.message;
  }

  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

export function observeErrors(
  target: Window,
  report: (input: ErrorReport) => void,
  context: () => ErrorContext = () => ({}),
) {
  const onError = (event: ErrorEvent) => {
    const cause: unknown = event.error;

    report({
      kind: "uncaught",
      message: event.message || describe(cause),
      ...(cause instanceof Error && cause.stack ? { stack: cause.stack } : {}),
      ...context(),
    });
  };

  const onRejection = (event: PromiseRejectionEvent) => {
    const reason: unknown = event.reason;

    report({
      kind: "rejection",
      message: describe(reason),
      ...(reason instanceof Error && reason.stack
        ? { stack: reason.stack }
        : {}),
      ...context(),
    });
  };

  const originalConsoleError = globalThis.console.error.bind(
    globalThis.console,
  );

  globalThis.console.error = (...args: unknown[]) => {
    report({
      kind: "console",
      message: args.map((arg) => describe(arg)).join(" "),
      ...context(),
    });

    originalConsoleError(...args);
  };

  target.addEventListener("error", onError);

  target.addEventListener("unhandledrejection", onRejection);

  return () => {
    target.removeEventListener("error", onError);

    target.removeEventListener("unhandledrejection", onRejection);

    globalThis.console.error = originalConsoleError;
  };
}
