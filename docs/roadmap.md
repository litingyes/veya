# Roadmap

## M0 — Initialization

- [x] Vite+ toolchain: one config, hooks, staged checks, landmines rules
- [x] `@veya/protocol` with a documented reference checked by tests
- [x] In-app sensors: trace, components, network, errors, state, transport
- [x] React boundaries, state bridge and error boundary
- [x] Vite plugin: runtime injection and JSX source annotation
- [x] Instrumented dashboard with planted defects
- [x] CDP client over an injectable target
- [x] Hub: sessions, evidence store, SSE, commands with expectations
- [x] Signals R001–R008
- [x] Nine MCP tools over HTTP and stdio
- [x] Electron console and product window (shell builds; see D-010)
- [x] Public documentation site in English and Simplified Chinese
- [x] Acceptance suite green against a live Electron app

## M1 — Context compilation (done)

- [x] Incremental context diffs: `veya_context` baseline and diff documents.
- [x] Budgeted context: 8 KiB default in UTF-8 bytes, explicit `omitted` and `next`.
- [x] Agent window with its own profile, separate from the human window.
- [x] `perform` as an ordered click-and-expect step list with per-step outcomes.
- [x] Page-owned sessions: any page is a black-box session, and the runtime upgrades it in place.
- [x] CLI over the hub HTTP API, discovery file, `veya_survey` and `veya_capabilities`.
- [x] macOS app bundle, first-launch CLI install, GitHub Release workflow.

## M2 — Judgement

- [x] Visual comparison against a reference page, with tokens and computed CSS.
- Task-simulated UX review, recorded as evidence rather than a score.
- [x] Scenario DSL that compiles to the protocol's commands.

## M3 — Exploration

- Fault injection through CDP: latency, 500s, empty and oversized data.
- State-space exploration with coverage over component states.
- Regression suites generated from what exploration found.
