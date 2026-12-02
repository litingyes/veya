import {
  type ActionResult,
  type Command,
  type EventEnvelope,
  type Expectation,
} from "@veya/protocol";
import { executeSteps } from "./steps.ts";

export interface CommandContext {
  command: Command;
  click: (target: string) => Promise<string | null>;
  mark: () => number;
  capture: () => Promise<string>;
  wait: (
    scope: { traceId: string; fromIndex: number },
    expect: Expectation,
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
  const empty: EventEnvelope[] = [];
  const noChanges: ActionResult["stateChanges"] = [];

  const result = (ok: boolean, extra: Partial<ActionResult> = {}) => {
    const value: ActionResult = {
      ok,
      action: command,
      observed: extra.observed ?? empty,
      stateChanges: extra.stateChanges ?? noChanges,
      ...(extra.traceId ? { traceId: extra.traceId } : {}),
      ...(extra.steps ? { steps: extra.steps } : {}),
      ...(extra.evidence ? { evidence: extra.evidence } : {}),
      ...(extra.error ? { error: extra.error } : {}),
    };

    return value;
  };

  if (command.kind === "perform") {
    const outcome = await executeSteps(context);

    return result(outcome.ok, outcome);
  }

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

  return result(true, { traceId });
}
