# M2.2 — Scenario DSL compiled to protocol commands

> Approved 2026-12-04. Internal plan; not part of the public documentation site.
> The visual-comparison plan numbers this M2.2 and the task-simulated UX review M2.3; the
> review builds on scenarios and is out of scope here.

**Goal:** an agent can save a verified flow as a named JSON document and run it through MCP
or the CLI. The hub compiles the document to the existing protocol commands — each click
and its expectations become one `perform`; navigate, resize and screenshot map one-to-one —
executes them in order, stops at the first failure and returns a per-step report with
scenario indexes, trace ids and screenshot artifact ids. No new command kind, event type or
protocol version.

## Current state

- M2.1 visual comparison shipped; no scenario code existed.
- `executeCommand` already handled `navigate`, `click`, `resize`, `screenshot` and
  `perform`; state expectations on black-box pages already returned
  `unsupported_without_runtime`.
- The recorder emitted `navigation.committed` and refreshed the snapshot on load for both
  white-box and black-box pages; the runtime emitted `session.hello` on every start.
- MCP had 13 tools; the CLI was a thin hub HTTP client; the desktop app changed nothing
  because it builds operations from `HubServices`.
- `packages/protocol/src` held 20 source files (landmines limit 20) and
  `packages/hub/src/hub.ts` was 478 lines (limit 500), so new protocol files went into a
  `scenario/` subdirectory and the command closure was extracted first.

## Contract

`POST /v1/sessions/:id/scenario` accepts the document and returns `ScenarioReport`.

```ts
type Scenario = {
  name: string; // 1-120
  description?: string; // <= 500
  timeoutMs: number; // 1000-60000, default 10000
  steps: ScenarioStep[]; // 1-24
};

type ScenarioStep =
  | { kind: "navigate"; url: string } // http(s), <= 2048
  | { kind: "resize"; width: number; height: number } // 320-2560 x 240-1600
  | { kind: "click"; target: string } // <= 200
  | { kind: "expect"; expect: Expectation } // events?, state?
  | { kind: "screenshot"; label?: string }; // <= 80
```

Rules:

- Every click needs at least one expect before the next click or the next navigate, resize
  or screenshot; an expect only appears inside such a group.
- A click group holds at most 12 steps (one `perform`); a document holds at most 12
  screenshots.
- `timeoutMs` is the wait budget for each expect and for navigation readiness.

```ts
type ScenarioReport = {
  ok: boolean;
  name: string;
  sessionId: string;
  startedAt: number;
  finishedAt: number;
  steps: Array<{
    index: number; // scenario index
    kind: "navigate" | "resize" | "click" | "expect" | "screenshot";
    ok: boolean;
    traceId?: string;
    artifactId?: string;
    label?: string;
    missing?: string[];
    error?: { code: string; message: string };
  }>;
  error?: {
    code: string;
    message: string;
    stepIndex?: number;
    missing?: string[];
  };
};
```

Errors: `expectation_timeout`, `action_unavailable`, `unsupported_without_runtime`,
`host_unavailable`, `target_required`, `navigate_timeout`, `command_failed`. Invalid
documents are a 400 from the route and a usage error (exit 3) from the CLI.

## Design

### Compilation

`compileScenario` returns `{ command, indexes }[]`:

| Scenario               | Command                                                     |
| ---------------------- | ----------------------------------------------------------- |
| navigate               | `{ kind: "navigate", value: url }`                          |
| resize                 | `{ kind: "resize", value: "WxH" }`                          |
| screenshot             | `{ kind: "screenshot" }`                                    |
| click plus its expects | `{ kind: "perform", steps, timeoutMs: scenario.timeoutMs }` |

One `perform` per click group keeps the scenario index mapping one-to-one and avoids
splitting a group at the 12-step boundary.

### Execution

1. Compile, then run each command through the same runner as `POST /commands`, so runtime
   channel routing, CDP fallback, the black-box state check and the artifact store behave
   identically.
2. Map `perform` step outcomes back to scenario indexes. If a command fails before it
   produces step outcomes, attribute the failure to the first expect in the group (the
   state check is the usual cause).
3. After a successful navigate, wait until the snapshot object changes or a
   `session.hello`/`navigation.committed` event appears after the mark. Expiry is
   `navigate_timeout`.
4. Stop at the first failure. The report joins the executed steps and the first error;
   later steps are absent.
5. No per-session serialisation; concurrent flows are the caller's responsibility, as with
   perform and visual.

### Surfaces

- Hub: `HubServices.scenario`, `POST /v1/sessions/:id/scenario`, `limits.scenarioSteps`.
- MCP: `veya_scenario` with `sessionId?`, `name`, `description?`, `timeoutMs?`, `steps`;
  `TOOL_MANIFEST` grows to 14.
- CLI: `veya scenario --file <path>`; local schema validation; exit 1 on a failed
  verification, 3 on a malformed document; artifact URLs in the human output.

## Tasks

1. Protocol — `scenario/document.ts`, `scenario/report.ts`, tests, export
   `expectationSchema`, index exports (allowance 19), docs coupling test for
   `SCENARIO_STEP_KINDS`.
2. Hub refactor — extract `command/wait.ts` and `command/runner.ts` from `hub.ts` without
   behaviour change.
3. Hub scenario — `scenario/compile.ts` and `scenario/service.ts` with tests; route;
   `services.scenario`; capabilities limit.
4. MCP — ops input and method, tool registration, manifest, tool count test, scenario run.
5. CLI — client method and test, `commands/scenario.ts`, delegation and usage, view lines.
6. E2E — acceptance success/failure/recovery on the instrumented demo; black-box
   navigate/click/screenshot and the unsupported state check; CLI file success and exit 1.
7. Docs — new bilingual guide, MCP/CLI/protocol/what-is/troubleshooting/getting-started,
   roadmap/decisions/changelog/README/PRODUCT/AGENTS, this plan.
8. Verify — `pnpm check`, `pnpm test:e2e`, manual MCP and CLI run.

## Review focus

| Failure mode                   | Handling                                                             |
| ------------------------------ | -------------------------------------------------------------------- |
| Unverified click               | schema refine; no page side effect                                   |
| Oversized document             | 24 steps, 12 screenshots, 12-step groups, 60s timeout                |
| State expectation on black-box | `unsupported_without_runtime` at the expect step                     |
| Navigate race                  | bounded wait for hello/navigation/fresh snapshot; `navigate_timeout` |
| Screenshot without a host      | `command_failed` at the screenshot step                              |
| Wrong failure index            | map perform outcomes back to scenario indexes                        |
| Concurrent flows               | documented; commands are not serialised                              |
| Hub file/export limits         | extraction, subdirectories, updated allowances                       |
| Test doubles                   | pure compiler tests, real hub + WebSocket peer, real Electron        |

## Verification

```bash
pnpm check
pnpm test:e2e
```

Manual: `pnpm dev:demo` and `pnpm dev`, then run a scenario file through the CLI and the
same document through `veya_scenario`. Expected: a per-step report, fetchable screenshot,
no new session, and the first failed step named with its missing checks.

## Out of scope

- Loops, conditionals, variables, templating or parameterised scenarios.
- Stored scenario libraries, `veya_scenarios`, file watching or CI integration.
- Visual comparison or signal evaluation as scenario steps.
- A console panel for scenario results.
- The M2.3 UX review, fault injection and state-space exploration.
- A protocol version bump or new event types.

## Assumptions

- A scenario is data, not a server-side file; the CLI reads the file and the MCP tool takes
  the document.
- One `perform` per click group is enough; groups are capped instead of packed across a
  12-step boundary.
- Navigation readiness is evidence-based; the live page must render its targets by the
  first click, as with any command.
- The report is the response; evidence is read through trace ids and artifact URLs.
