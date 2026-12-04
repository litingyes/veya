import { describe, expect, it } from "vite-plus/test";
import { type Scenario, scenarioSchema } from "@veya/protocol";
import { compileScenario } from "./compile.ts";

function scenario(steps: unknown[]) {
  return scenarioSchema.parse({ name: "test", steps });
}

describe("scenario compilation", () => {
  it("maps navigation, resize and screenshots to commands", () => {
    const compiled = compileScenario(
      scenario([
        { kind: "navigate", url: "http://127.0.0.1:5173/" },
        { kind: "resize", width: 1_280, height: 800 },
        { kind: "screenshot", label: "loaded" },
      ]),
    );

    expect(compiled).toEqual([
      {
        command: { kind: "navigate", value: "http://127.0.0.1:5173/" },
        indexes: [0],
      },
      {
        command: { kind: "resize", value: "1280x800" },
        indexes: [1],
      },
      {
        command: { kind: "screenshot" },
        indexes: [2],
      },
    ]);
  });

  it("compiles a click and its expectations into one perform", () => {
    const compiled = compileScenario(
      scenario([
        { kind: "click", target: "project.create" },
        {
          kind: "expect",
          expect: { state: { "dashboard.dialogOpen": true } },
        },
        { kind: "expect", expect: { events: ["state.changed"] } },
      ]),
    );

    expect(compiled).toEqual([
      {
        command: {
          kind: "perform",
          timeoutMs: 10_000,
          steps: [
            { kind: "click", target: "project.create" },
            {
              kind: "expect",
              expect: { state: { "dashboard.dialogOpen": true } },
            },
            { kind: "expect", expect: { events: ["state.changed"] } },
          ],
        },
        indexes: [0, 1, 2],
      },
    ]);
  });

  it("keeps click groups separate around a screenshot", () => {
    const compiled = compileScenario(
      scenario([
        { kind: "click", target: "dialog.open" },
        { kind: "expect", expect: { events: ["state.changed"] } },
        { kind: "screenshot" },
        { kind: "click", target: "dialog.confirm" },
        { kind: "expect", expect: { events: ["network.request.completed"] } },
      ]),
    );

    expect(compiled.map((entry) => entry.command.kind)).toEqual([
      "perform",
      "screenshot",
      "perform",
    ]);

    expect(compiled.map((entry) => entry.indexes)).toEqual([
      [0, 1],
      [2],
      [3, 4],
    ]);
  });

  it("forwards the scenario timeout to every perform", () => {
    const parsed: Scenario = scenarioSchema.parse({
      name: "fast",
      timeoutMs: 2_500,
      steps: [
        { kind: "click", target: "a" },
        { kind: "expect", expect: { events: ["state.changed"] } },
      ],
    });

    const [compiled] = compileScenario(parsed);

    expect(compiled?.command).toMatchObject({ timeoutMs: 2_500 });
  });
});
