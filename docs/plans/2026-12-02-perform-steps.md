# M1.4 — Declarative perform steps

> Approved 2026-12-02. Internal plan; not part of the public documentation site.

**Goal:** let an agent express and verify a short flow in one `veya_perform` call: an
ordered list of clicks and expectations, with the first unmet expectation stopping the list
and naming its step.

## Current state

- `perform` takes one `target` and one `expect` (`{ events, state }`), and waits on that
  click's trace. A flow with two actions needs two calls, and a failure names only the
  expectation, not the step that produced it.
- `click` commands also accept `expect`, but no MCP tool exposes that shape.
- `ActionResult.stateChanges` is declared and always empty.
- Context compilation and the agent window are done; this is the last M1 item.

## Design

### Contract

`veya_perform({ steps, timeoutMs? })` and the protocol command
`{ kind: "perform", steps, timeoutMs? }`. A step is one of:

- `{ kind: "click", target }` — click a semantic id or CSS selector in the window that owns
  the session.
- `{ kind: "expect", expect: { events?, state? } }` — wait for event types in the most
  recent click's trace, and for current dotted state paths to match.

`steps` is 1–12 long, starts with a click and contains at least one expect; an expect step
needs events or state. The top-level `expect` on a command and `veya_perform.target` are
removed; this is a pre-release break with no alias (T-008).

`timeoutMs` is the wait budget for each expect step (default 5000, maximum 60000), not a
total budget. A click is bounded by the existing runtime channel timeout and the host.

### Execution

- `executeSteps` walks the list in order. A click records a mark (the current session event
  count); later expectations slice from it.
- An expectation sees the events of the most recent click's trace, plus the current snapshot
  state. A click delivered through the CDP fallback has no runtime trace; its expectations
  use the events recorded after the click.
- The first unmet expectation or unresolved click stops the list. Later steps do not run.
- State values compare with `isDeepStrictEqual`, so object key order does not matter.

### Result

`ActionResult` gains `steps: [{ index, kind, ok, traceId?, missing? }]` and
`error.stepIndex`. `traceId` is the last click's trace. `observed` is the deduplicated union
of the expectation scopes; `stateChanges` is derived from the `state.changed` events among
them, which also fills a field that was always empty.

A failing expectation carries `code: "expectation_timeout"`, `missing` and `stepIndex`; a
click that cannot be resolved carries `action_unavailable` and `stepIndex`; a bare perform
carries `steps_required`.

## Tasks

1. `@veya/protocol`: `perform.ts` step schema and limits; `action.ts` command and result
   changes; `index.ts` export; landmines export count.
2. `@veya/hub`: `executeSteps`, scoped waits, `mark`, deep equality, tests.
3. `@veya/mcp`: `steps` input, operations mapping, tool description, tests.
4. E2E: the acceptance flows use step lists; assert per-step outcomes and the failing step.
5. Docs: MCP, getting started, signals, troubleshooting, what-is-veya, protocol, roadmap,
   decisions, README, this plan, in English and Simplified Chinese.
6. Verify: `pnpm check`, `pnpm test:e2e`.

## Verification

```bash
pnpm check
pnpm test:e2e
```

## Out of scope

- Navigate, resize or screenshot steps; the scenario DSL (M2).
- Per-step timeouts, branching, loops or variables.
- Serialising commands per session.
- A console view of perform results.
- A protocol version bump or new event types.
