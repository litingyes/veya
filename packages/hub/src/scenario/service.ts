import {
  type ActionResult,
  type Command,
  type Scenario,
  type ScenarioReport,
  type ScenarioStepReport,
  type Snapshot,
} from "@veya/protocol";
import { type SessionRecord } from "../session/session.ts";
import { compileScenario } from "./compile.ts";

interface ScenarioServiceOptions {
  record(id: string): SessionRecord | null;
  command(id: string, command: Command): Promise<ActionResult>;
  onUpdate(listener: () => void): () => void;
  now(): number;
}

function stepOf(scenario: Scenario, index: number) {
  const step = scenario.steps[index];

  if (!step) {
    throw new Error(`No scenario step at ${index}`);
  }

  return step;
}

function stepErrorOf(result: ActionResult) {
  const error = result.error ?? {
    code: "command_failed",
    message: "The command failed",
  };

  return { code: error.code, message: error.message };
}

function failureOf(scenario: Scenario, index: number, result: ActionResult) {
  const error = result.error ?? {
    code: "command_failed",
    message: "The command failed",
  };

  const step = stepOf(scenario, index);

  const message =
    error.code === "expectation_timeout" && error.missing?.length
      ? `Expected ${error.missing.join(", ")} but never observed it`
      : error.code === "action_unavailable" && step.kind === "click"
        ? `Could not click ${step.target}`
        : error.message;

  return {
    code: error.code,
    message,
    stepIndex: index,
    ...(error.missing ? { missing: error.missing } : {}),
  };
}

function firstExpectIndex(scenario: Scenario, indexes: number[]) {
  return (
    indexes.find((index) => scenario.steps[index]?.kind === "expect") ??
    indexes[0] ??
    0
  );
}

function waitForNavigation(input: {
  record: SessionRecord;
  before: Snapshot | null;
  fromIndex: number;
  timeoutMs: number;
  onUpdate: (listener: () => void) => () => void;
}) {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe: (() => void) | null = null;

    const fresh = () =>
      input.record.snapshot !== input.before ||
      input.record.events
        .slice(input.fromIndex)
        .some(
          (event) =>
            event.type === "session.hello" ||
            event.type === "navigation.committed",
        );

    const finish = (ready: boolean) => {
      if (settled) {
        return;
      }

      settled = true;

      if (timer) {
        clearTimeout(timer);
      }

      unsubscribe?.();

      resolve(ready);
    };

    const check = () => {
      if (fresh()) {
        finish(true);
      }
    };

    timer = setTimeout(() => finish(false), input.timeoutMs);

    unsubscribe = input.onUpdate(check);

    check();
  });
}

export function createScenarioService(options: ScenarioServiceOptions) {
  return async (id: string, scenario: Scenario) => {
    const record = options.record(id);
    const startedAt = options.now();
    const steps: ScenarioStepReport[] = [];
    const compiled = compileScenario(scenario);
    let failure: ScenarioReport["error"] | undefined;

    if (!record) {
      return {
        ok: false,
        name: scenario.name,
        sessionId: id,
        startedAt,
        finishedAt: options.now(),
        steps,
        error: { code: "session_missing", message: `No session ${id}` },
      };
    }

    const report = () => ({
      ok: failure === undefined,
      name: scenario.name,
      sessionId: id,
      startedAt,
      finishedAt: options.now(),
      steps,
      ...(failure ? { error: failure } : {}),
    });

    const run = async (index: number): Promise<void> => {
      const entry = compiled[index];

      if (!entry || failure) {
        return;
      }

      const before = record.snapshot;
      const fromIndex = record.events.length;
      let result: ActionResult;

      try {
        result = await options.command(id, entry.command);
      } catch (error) {
        const failedIndex = firstExpectIndex(scenario, entry.indexes);

        const message =
          error instanceof Error ? error.message : "The command failed";

        steps.push({
          index: failedIndex,
          kind: stepOf(scenario, failedIndex).kind,
          ok: false,
          error: { code: "command_failed", message },
        });

        failure = {
          code: "command_failed",
          message,
          stepIndex: failedIndex,
        };

        return;
      }

      if (entry.command.kind === "navigate") {
        const failedIndex = entry.indexes[0] ?? 0;

        if (!result.ok) {
          const error = result.error ?? {
            code: "host_unavailable",
            message: "The page could not navigate",
          };

          steps.push({
            index: failedIndex,
            kind: "navigate",
            ok: false,
            error: { code: error.code, message: error.message },
          });

          failure = {
            code: error.code,
            message: error.message,
            stepIndex: failedIndex,
          };

          return;
        }

        const ready = await waitForNavigation({
          record,
          before,
          fromIndex,
          timeoutMs: scenario.timeoutMs,
          onUpdate: (listener) => options.onUpdate(listener),
        });

        if (!ready) {
          const message = `The page did not report a navigation within ${scenario.timeoutMs} ms`;

          steps.push({
            index: failedIndex,
            kind: "navigate",
            ok: false,
            error: { code: "navigate_timeout", message },
          });

          failure = {
            code: "navigate_timeout",
            message,
            stepIndex: failedIndex,
          };

          return;
        }

        steps.push({ index: failedIndex, kind: "navigate", ok: true });

        return run(index + 1);
      }

      if (entry.command.kind === "screenshot") {
        const failedIndex = entry.indexes[0] ?? 0;
        const step = stepOf(scenario, failedIndex);
        const artifactId = result.evidence?.screenshotArtifactId;

        steps.push({
          index: failedIndex,
          kind: "screenshot",
          ok: result.ok,
          ...(artifactId ? { artifactId } : {}),
          ...(step.kind === "screenshot" && step.label
            ? { label: step.label }
            : {}),
          ...(!result.ok ? { error: stepErrorOf(result) } : {}),
        });

        if (!result.ok) {
          failure = failureOf(scenario, failedIndex, result);

          return;
        }

        return run(index + 1);
      }

      if (entry.command.kind === "resize") {
        const failedIndex = entry.indexes[0] ?? 0;

        steps.push({
          index: failedIndex,
          kind: "resize",
          ok: result.ok,
          ...(!result.ok ? { error: stepErrorOf(result) } : {}),
        });

        if (!result.ok) {
          failure = failureOf(scenario, failedIndex, result);

          return;
        }

        return run(index + 1);
      }

      for (const outcome of result.steps ?? []) {
        const stepIndex = entry.indexes[outcome.index];

        if (stepIndex === undefined) {
          continue;
        }

        steps.push({
          index: stepIndex,
          kind: stepOf(scenario, stepIndex).kind,
          ok: outcome.ok,
          ...(outcome.traceId ? { traceId: outcome.traceId } : {}),
          ...(outcome.missing ? { missing: outcome.missing } : {}),
        });
      }

      if (!result.ok) {
        const failedIndex =
          result.error?.stepIndex !== undefined
            ? (entry.indexes[result.error.stepIndex] ??
              firstExpectIndex(scenario, entry.indexes))
            : firstExpectIndex(scenario, entry.indexes);

        const error = failureOf(scenario, failedIndex, result);
        const reported = steps.find((step) => step.index === failedIndex);

        if (reported) {
          reported.ok = false;
          reported.error = { code: error.code, message: error.message };
        } else {
          steps.push({
            index: failedIndex,
            kind: stepOf(scenario, failedIndex).kind,
            ok: false,
            error: { code: error.code, message: error.message },
          });
        }

        failure = error;

        return;
      }

      return run(index + 1);
    };

    await run(0);

    return report();
  };
}
