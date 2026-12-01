# Veya v0.1 — Repository Initialization Plan

> Approved 2026-12-01. Execute task by task; each task ends with a green check and a
> Conventional Commit on `release`. No push, no tags.

**Goal:** initialize `veya` as an agent development environment where the desktop app is
the browser runtime, and prove the loop end to end: an instrumented app reports its
structure, state and events; the hub joins that with CDP evidence; MCP hands the result to
any agent; deterministic signals name the defects with evidence and source locations.

**Architecture:** one Electron process hosts the hub, the MCP endpoint, a product window
driven over CDP, and a console renderer. `@veya/protocol` is the only cross-boundary
contract; `@veya/runtime` + `@veya/vite-plugin` are the white-box channel; `@veya/cdp` is
the black-box channel; `@veya/signals` turns evidence into findings; `@veya/mcp` exposes
nine tools over Streamable HTTP and stdio.

**Tech stack:** Node >= 26, pnpm 12.23.0, Vite+ 1.8.0 (inlined Vite, Vitest, Oxlint, Oxfmt,
tsrs), landmines rules, React 19, Electron 45, zod 4, ws 8, MCP TypeScript SDK 1.32.

**Spec:** `docs/rfc/0001-app-as-runtime.md`

## Global constraints

- ESM only; no `enum` / `namespace`; relative imports carry `.ts` / `.tsx`.
- Packages export explicit entrypoints (`./src/index.ts`), never `"./*"` wildcards.
- No prose comments; TSDoc only on exported API under `packages/`.
- Source files <= 500 lines, <= 20 source files per directory, <= 6 exports per module.
- Tests live beside their subject as `*.test.ts(x)`; `test/`-style directories hold only
  cross-functional suites.
- No test doubles: no module mocks, no stubbed globals, no fake responses. Network is
  intercepted by MSW with `onUnhandledRequest: "error"`; sockets and servers are real.
- No fixed sleeps, no retries, no raised timeouts, no clock-deadline polling in tests.
- Instrumentation is development-only; production builds never include `@veya/*`.
- Hub and MCP listen on `127.0.0.1` only. Port 7317, data under `.veya/`.

## Review focus

| Failure mode                               | Where it must be handled                                             |
| ------------------------------------------ | -------------------------------------------------------------------- |
| App not running, port taken                | CLI exit 2 with the start command; MCP error text; hub refuses twice |
| DevTools steals the CDP session            | `cdp.detached` event, degraded snapshot, backoff reattach            |
| Reload storms interleave sessions          | new session id, old one marked `replaced`, no mixed events           |
| Event flood from scroll/drag               | ring buffer, throttling, `limit` default 200 on MCP                  |
| Non-serialisable state                     | sanitised snapshot, session never lost                               |
| Duplicate white-box and black-box evidence | `dedupeKey` merge in signals                                         |
| Component without source annotation        | `source: null` plus `R008`, never invented                           |
| Agent command with no answer               | `timeoutMs` then `{ ok: false, error: { code: "timeout" } }`         |
| E2E racing a cold start                    | await the `veya:ready` line and events, never a sleep                |

## Tasks

### T1 — Workspace and Vite+ configuration

Files: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `.nvmrc`, `.editorconfig`,
`.gitignore`, `tsconfig.json`, `vite.config.ts`, `.vite-hooks/pre-commit`, `docs/`.

- Install `vite-plus@^1.8.0`, `@interfere/landmines@^0.4.0`, `@types/node`.
- One `vite.config.ts` carries `run`, `fmt`, `lint`, `staged`, `test`, the landmines plugin
  and every rule; `denyWarnings: true`.
- `prepare` runs `vp config --no-agent`; the pre-commit hook runs `vp staged`.
- Verify: `vp fmt --check`, `vp check`, `git config core.hooksPath`.

### T2 — `@veya/protocol`

One zod definition per boundary type, plus `PROTOCOL_VERSION`, `EVENT_TYPES`, the JSON
schema map and `docs/protocol.md` kept honest by a coupling test.

### T3 — `@veya/runtime`

Trace context, ring-buffered event bus, DOM semantic tree from `data-veya-*`, fetch/XHR
instrumentation, error capture, state diffing, diagnostics, snapshot assembly, WebSocket
transport with reconnect.

### T4 — `@veya/react`

`VeyaProvider`, `AgentComponent`, `useVeyaState`, `useVeyaNode`, `VeyaErrorBoundary`.

### T5 — `@veya/vite-plugin`

Self-contained Vite plugin (no `vite` import): Babel pre-transform that stamps
`data-veya-loc` and `data-veya-comp` on host elements, virtual client module, index.html
injection in dev only.

### T6 — `apps/demo`

React dashboard with a mock API middleware and five planted defects: revenue request 500
with no error state, empty state without guidance, 390px horizontal overflow, a swallowed
`console.error`, an unlabelled icon button.

### T7 — `@veya/cdp`

`CdpTarget` interface plus a client for enabling domains, input dispatch, box geometry,
screenshots, viewport emulation, accessibility tree and contrast computation.

### T8 — `@veya/hub`

Session registry, evidence store in JSONL with artefacts, SSE stream, command channel with
timeouts, runtime WebSocket channel, HTTP routes.

### T9 — `@veya/signals`

Rules `R001`–`R008` as pure functions over snapshot, events and artefacts.

### T10 — `@veya/mcp`

Nine tools over `VeyaOperations`, mounted as stateless Streamable HTTP on the app's server
and served over stdio by the CLI.

### T11 — `apps/desktop`

Electron main: attach CDP, create hub, serve, mount MCP, open console and product windows,
print `veya:ready`. Console renderer: five panels reading from the hub.

### T12 — `@veya/cli`

`veya app`, `inspect`, `events`, `trace`, `signals`, `screenshot`, `perform`, `doctor`,
`mcp`; a client that fails with the start command when the app is down.

### T13 — Acceptance and documentation

Three e2e suites against a real Electron process, README, PRODUCT, AGENTS, decisions,
roadmap, glossary, protocol reference.

## Verification

```bash
pnpm check        # vp check (fmt, lint, typecheck, warnings denied) && vp test run
pnpm test:e2e     # real Electron, HTTP assertions only
pnpm dev:demo     # the app under development
pnpm dev          # the environment: hub, MCP, product window
node packages/cli/src/bin.ts doctor
```

## Risks

| Risk                                                         | Mitigation                                                          |
| ------------------------------------------------------------ | ------------------------------------------------------------------- |
| GitHub releases unreachable for the Electron binary          | `ELECTRON_MIRROR=https://registry.npmmirror.com/-/binary/electron/` |
| `vp` wanting to write outside the workspace                  | run `./node_modules/.bin/vp`; escalate once for install if required |
| Vite+ inlines Vite, so `@vitejs/plugin-react` cannot resolve | plugin stays self-contained, no Fast Refresh in v0.1                |
| `denyWarnings` makes landmines warnings fatal                | split modules, keep barrels small, add exact `allow` entries        |
| No test doubles allowed                                      | real sockets and servers, MSW for HTTP, protocol behaviour in e2e   |
