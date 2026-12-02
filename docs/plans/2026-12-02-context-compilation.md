# M1.1 — Context compilation: `veya_context`

> Approved 2026-12-02. Internal plan; not part of the public documentation site.

**Goal:** make the agent's default read a small, source-linked, budgeted brief instead of a
full snapshot, and make repeated reads incremental.

## Current state

- M0 is complete. `pnpm test` and `pnpm test:e2e` are green; D-010 is resolved by
  `vite-plugin-electron`.
- `veya_inspect` returns the full snapshot with the complete component tree, bounds, props
  and diagnostics. There is no budget and no cursor.
- The console polls `POST /signals` and renders a hand-written compact JSON, not the
  document an agent reads.
- M1's first two bullets are context compilation; the agent window and the declarative
  `perform` steps are separate, later features.

## Design

### Surfaces

- MCP: `veya_context({ sessionId?, since?, maxBytes? })`.
- HTTP: `GET /v1/sessions/:id/context?since=&maxBytes=`, returning `{ context }`.
- Console: the Agent context panel reads the same document; Signals uses its `signals`.
- `veya_inspect` stays the full-snapshot escape hatch.

### Document

`@veya/protocol` owns `ContextDocument`: a discriminated union on `baseline`.

- Baseline: page, failing signals, flat components with `parentId` and `source`, state,
  diagnostics, recent events, `omitted`, `next`.
- Diff: page, failing signals, `since`, `changes.components` (`added`, `removed`,
  `changed`), `changes.state` (`path`, `previous`, `current`), `changes.events`.
- Components are a pre-order flat list without bounds, props or children. Events are
  summaries with `seq`, `t`, `type`, `traceId`, `summary`.
- Signals are current failing findings in both modes; they are not diffed. The brief never
  probes; layout signals reuse the last probe and `page.probe` reports its viewport.

### Budget

- `CONTEXT_BUDGET = { default: 8192, min: 1024, max: 65536 }`.
- Measured as UTF-8 bytes of compact JSON. `veya_context` returns compact JSON so
  `budget.usedBytes` is the actual tool payload. The HTTP envelope and console pretty
  printing are outside the document budget.
- Packing priority: failing signals, problem components, state, diagnostics, navigation
  components, recent events, remaining components.
- Greedy inclusion, then trim from the lowest priority until the exact serialized size
  fits. A candidate that does not fit is skipped. `omitted` counts what was left out and
  `next` names the tool calls that return it.

### Cursors

- A cursor is opaque and session-scoped; it encodes the session so a cursor from another session cannot match.
- It points at a `ContextPoint { cursor, seq, capturedAt, snapshot }` in a bounded history,
  32 points by default (`HubOptions.contextHistory`).
- Only runtime snapshots add points. Reading the brief does not, so console polling cannot
  invalidate an agent's cursor.
- `seq` is the last event sequence received before the snapshot. A diff includes events
  with `seq > base.seq`.
- An unknown, expired, other-session or post-restart cursor returns a baseline with
  `baselineReason: "cursor_unavailable"`; it is not an error.

### Packages

- New `@veya/context`: pure projection, diff, event summaries and budget packing. Depends
  only on `@veya/protocol`; no IO.
- `@veya/hub` owns the snapshot history and composes `evaluateSignals` + `compileContext`.
- `@veya/mcp` exposes the tool; the console reads the HTTP route.
- D-001 becomes ten packages plus two apps. Protocol stays 0.1; no new event types.

## Tasks

1. Truth-up: mark the M0 acceptance suite green; resolve D-010/D-002; mark M1 in progress.
2. `@veya/protocol`: context schemas, `CONTEXT_BUDGET`, component/event types.
3. `@veya/context`: `compileContext`, projection, deep diff, summaries, packing, tests.
4. `@veya/hub`: `ContextHistory`, `HubOptions.contextHistory`, `services.context`,
   `GET /context`, tests.
5. `@veya/mcp`: `veya_context` with compact JSON, tests.
6. Console: fetch the document, render budget/cursor/omissions, use its signals.
7. E2E: baseline content and exact byte budget; open the dialog, read a baseline, cancel,
   read a diff; unknown cursor falls back.
8. Docs: new bilingual context guide, MCP/console/getting-started/what-is-veya/signals/
   troubleshooting/protocol, roadmap, decisions, README, AGENTS, PRODUCT, this plan.
9. Verify: `pnpm check`, `pnpm test:e2e`.

## Verification

```bash
pnpm check
pnpm test:e2e
```

`pnpm test:e2e` builds the desktop bundle first, so it never runs a stale Electron main.

## Out of scope

- Agent window with its own profile.
- Declarative multi-step `perform`.
- Scenario DSL, fault injection, state-space exploration.
- Screenshots or bounds inside the brief.
- Automatic probing, LLM summaries, token counting.
- A protocol version bump or new event types.
