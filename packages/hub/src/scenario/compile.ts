import { type Command, type PerformStep, type Scenario } from "@veya/protocol";

export interface CompiledCommand {
  command: Command;
  indexes: number[];
}

export function compileScenario(scenario: Scenario) {
  const compiled: CompiledCommand[] = [];
  const { steps } = scenario;
  let index = 0;

  while (index < steps.length) {
    const step = steps[index];

    if (!step) {
      break;
    }

    if (step.kind === "navigate") {
      compiled.push({
        command: { kind: "navigate", value: step.url },
        indexes: [index],
      });

      index += 1;
    } else if (step.kind === "resize") {
      compiled.push({
        command: { kind: "resize", value: `${step.width}x${step.height}` },
        indexes: [index],
      });

      index += 1;
    } else if (step.kind === "screenshot") {
      compiled.push({ command: { kind: "screenshot" }, indexes: [index] });

      index += 1;
    } else if (step.kind === "click") {
      const indexes = [index];

      const performSteps: PerformStep[] = [
        { kind: "click", target: step.target },
      ];

      let cursor = index + 1;
      let next = steps[cursor];

      while (next?.kind === "expect") {
        performSteps.push({ kind: "expect", expect: next.expect });

        indexes.push(cursor);

        cursor += 1;

        next = steps[cursor];
      }

      compiled.push({
        command: {
          kind: "perform",
          steps: performSteps,
          timeoutMs: scenario.timeoutMs,
        },
        indexes,
      });

      index = cursor;
    } else {
      throw new Error("An expect step needs a preceding click");
    }
  }

  return compiled;
}
