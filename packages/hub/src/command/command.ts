import {
  type ActionResult,
  type Command,
  type EventEnvelope,
  type JsonObject,
} from "@veya/protocol";

export interface CommandContext {
  command: Command;
  now: () => number;
  state: () => JsonObject;
  click: (target: string) => Promise<string | null>;
  capture: () => Promise<string>;
  wait: (
    traceId: string,
    expect: Command["expect"],
    timeoutMs: number,
  ) => Promise<{ events: EventEnvelope[]; missing: string[] }>;
  navigate?: (url: string) => Promise<void>;
  resize?: (width: number, height: number) => Promise<void>;
}

function parseSize(value: string | undefined) {
  const [width, height] = (value ?? "").split("x").map(Number);

  return { width: width ?? 0, height: height ?? 0 };
}

export async function executeCommand(context: CommandContext) {
  const { command } = context;
  const timeoutMs = command.timeoutMs ?? 5_000;
  const empty: EventEnvelope[] = [];
  const stateChanges: ActionResult["stateChanges"] = [];

  const result = (ok: boolean, extra: Partial<ActionResult> = {}) => {
    const value: ActionResult = {
      ok,
      action: command,
      observed: extra.observed ?? empty,
      stateChanges: extra.stateChanges ?? stateChanges,
      ...(extra.traceId ? { traceId: extra.traceId } : {}),
      ...(extra.evidence ? { evidence: extra.evidence } : {}),
      ...(extra.error ? { error: extra.error } : {}),
    };

    return value;
  };

  if (command.kind === "navigate") {
    if (!context.navigate || !command.value) {
      return result(false, {
        error: {
          code: "host_unavailable",
          message: "This hub has no window to navigate",
        },
      });
    }

    await context.navigate(command.value);

    return result(true);
  }

  if (command.kind === "resize") {
    const size = parseSize(command.value);

    if (!context.resize || size.width <= 0 || size.height <= 0) {
      return result(false, {
        error: {
          code: "host_unavailable",
          message: "This hub has no window to resize",
        },
      });
    }

    await context.resize(size.width, size.height);

    return result(true);
  }

  if (command.kind === "screenshot") {
    const screenshotArtifactId = await context.capture();

    return result(true, { evidence: { screenshotArtifactId } });
  }

  if (!command.target) {
    return result(false, {
      error: {
        code: "target_required",
        message: "This command needs a target",
      },
    });
  }

  const traceId = await context.click(command.target);

  if (traceId === null) {
    return result(false, {
      error: {
        code: "action_unavailable",
        message: `Could not click ${command.target}`,
      },
    });
  }

  if (command.kind === "click" && !command.expect) {
    return result(true, { traceId });
  }

  const outcome = await context.wait(traceId, command.expect, timeoutMs);

  if (outcome.missing.length === 0) {
    return result(true, { traceId, observed: outcome.events });
  }

  return result(false, {
    traceId,
    observed: outcome.events,
    error: {
      code: "expectation_timeout",
      message: `Expected ${outcome.missing.join(", ")} but never observed it`,
      missing: outcome.missing,
    },
  });
}
