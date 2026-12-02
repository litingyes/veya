import {
  type ActionResult,
  type EventEnvelope,
  PERFORM_LIMITS,
} from "@veya/protocol";
import { type CommandContext } from "./command.ts";

type StepOutcome = {
  ok: boolean;
  traceId?: string;
  observed: EventEnvelope[];
  stateChanges: ActionResult["stateChanges"];
  steps: NonNullable<ActionResult["steps"]>;
  error?: ActionResult["error"];
};

type StepRunner = (index: number) => Promise<StepOutcome>;

function stateChangesOf(events: EventEnvelope[]) {
  const changes: ActionResult["stateChanges"] = [];

  for (const event of events) {
    if (event.type !== "state.changed") {
      continue;
    }

    const path = event.payload.path;

    if (typeof path !== "string") {
      continue;
    }

    changes.push({
      path,
      previous: event.payload.previous ?? null,
      current: event.payload.current ?? null,
    });
  }

  return changes;
}

export async function executeSteps(context: CommandContext) {
  const { command } = context;
  const steps = command.steps ?? [];
  const timeoutMs = command.timeoutMs ?? PERFORM_LIMITS.defaultTimeoutMs;
  const outcomes: NonNullable<ActionResult["steps"]> = [];
  const observed = new Map<string, EventEnvelope>();
  let traceId = "";
  let fromIndex = 0;

  const outcome = (value: { ok: boolean; error?: ActionResult["error"] }) => {
    const events = [...observed.values()];

    return {
      ...value,
      ...(traceId ? { traceId } : {}),
      observed: events,
      stateChanges: stateChangesOf(events),
      steps: outcomes,
    };
  };

  if (steps.length === 0) {
    return outcome({
      ok: false,
      error: {
        code: "steps_required",
        message: "A perform command needs a steps list",
      },
    });
  }

  const run: StepRunner = async (index) => {
    const step = steps[index];

    if (!step) {
      return outcome({ ok: true });
    }

    if (step.kind === "click") {
      const mark = context.mark();

      const clicked = await context.click(step.target);

      if (clicked === null) {
        outcomes.push({ index, kind: "click", ok: false });

        return outcome({
          ok: false,
          error: {
            code: "action_unavailable",
            message: `Could not click ${step.target}`,
            stepIndex: index,
          },
        });
      }

      traceId = clicked;

      fromIndex = mark;

      outcomes.push({
        index,
        kind: "click",
        ok: true,
        ...(clicked ? { traceId: clicked } : {}),
      });

      return run(index + 1);
    }

    const waited = await context.wait(
      { traceId, fromIndex },
      step.expect,
      timeoutMs,
    );

    for (const event of waited.events) {
      observed.set(event.id, event);
    }

    if (waited.missing.length > 0) {
      outcomes.push({
        index,
        kind: "expect",
        ok: false,
        ...(traceId ? { traceId } : {}),
        missing: waited.missing,
      });

      return outcome({
        ok: false,
        error: {
          code: "expectation_timeout",
          message: `Step at index ${index} expected ${waited.missing.join(", ")} but never observed it`,
          missing: waited.missing,
          stepIndex: index,
        },
      });
    }

    outcomes.push({
      index,
      kind: "expect",
      ok: true,
      ...(traceId ? { traceId } : {}),
    });

    return run(index + 1);
  };

  return run(0);
}
