# AGENTS.md

Repository guidance for humans and coding agents working on Veya.

## What this repo is

An agent development environment. One Electron app hosts the hub, the MCP endpoint and the
browser runtime; packages are the protocol, the in-app sensors, the CDP client, the signal
rules and the agent interface.

## Commands

```bash
pnpm install              # vp config installs the git hooks
pnpm check                # vp check (fmt, lint, typecheck) and vp test
pnpm test                 # vp test run packages apps
pnpm test:e2e             # real Electron, demo dev server, 73xx hub; ~15s
pnpm typecheck            # vp check --no-fmt --no-lint
pnpm dev                  # the environment: hub, MCP, product and console windows
pnpm dev:demo             # the instrumented dashboard on 127.0.0.1:5173 (any order)
```

Vite+ owns the toolchain: one `vite.config.ts` holds `fmt`, `lint`, `staged`, `run` and
`test`. Run TypeScript files with `vpx <file>`, never with `node` or `tsx`. Formatting is
not optional: the pre-commit hook runs `vp staged`.

## Rules

- **The app must run.** CLI, MCP and signals only work against a live app; every entry
  point must say so plainly instead of hanging.
- **Instrumentation is development only.** Production builds never include `@veya/*`.
- **No test doubles.** No module mocks, no stubbed globals, no fake responses. Use a real
  server, a real socket, MSW with `onUnhandledFrame: "error"`, or an end-to-end test.
- **No fixed sleeps, retries or raised timeouts** to make a test pass. Await a signal.
- **Landmines rules are errors.** Keep modules under 500 lines and 6 exports, directories
  under 20 source files, tests beside their subject, and no `scripts/` directories.
- **No prose comments.** TSDoc on exported API in `packages/` only; rationale goes in
  `docs/decisions.md`.
- **Do not edit `docs/protocol.md` without the schemas.** A test couples the document to
  `EVENT_TYPES` and `SIGNAL_RULE_IDS`.
- **Update the decision log with the code.** A deferred or changed decision belongs in
  `docs/decisions.md` in the same change.

## Package boundaries

| Package             | Owns                               | Must not                               |
| ------------------- | ---------------------------------- | -------------------------------------- |
| `@veya/protocol`    | schemas, types, constants          | import any other `@veya/*`             |
| `@veya/runtime`     | page sensors, state, transport     | import React or Electron               |
| `@veya/react`       | React bindings                     | own transport or DOM scanning          |
| `@veya/vite-plugin` | dev injection, JSX annotation      | import `vite` (it is inlined by Vite+) |
| `@veya/cdp`         | CDP client over a target           | import Electron                        |
| `@veya/hub`         | sessions, evidence, commands, HTTP | import Electron or MCP tools           |
| `@veya/signals`     | deterministic rules                | perform IO                             |
| `@veya/mcp`         | tool definitions and transports    | own session state                      |
| `apps/desktop`      | Electron assembly                  | contain product rules                  |

Only `apps/desktop` imports `electron`.

## Browser tests

There is no Playwright. The Electron shell is driven through the hub HTTP API; a CDP client
runs inside the app. Cold starts belong in `beforeAll` or the desktop bootstrap, never in a
test body.
