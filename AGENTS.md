# AGENTS.md

Repository guidance for humans and coding agents working on Veya.

## What this repo is

An agent development environment. One Electron app hosts the hub, the MCP endpoint, two
product windows (human and agent, with separate profiles) and a hidden reference window for
visual comparison; packages are the protocol, the in-app sensors, the CDP client, the
signal rules, the context compiler and the agent interface.

## Commands

```bash
pnpm install              # vp config installs the git hooks
pnpm check                # vp check, unit + docs tests, then the docs build
pnpm test                 # package tests plus the docs i18n check
pnpm test:e2e             # real Electron, demo dev server, 73xx hub; ~15s
pnpm typecheck            # vp check --no-fmt --no-lint
pnpm dev                  # hub, MCP, human and agent windows, console
pnpm dev:demo             # the instrumented dashboard on 127.0.0.1:5173 (any order)
pnpm docs:dev             # the public docs on 127.0.0.1:5175
pnpm docs:build           # static docs in docs/.vitepress/dist
pnpm docs:preview         # serve the production docs build
pnpm exec vpx apps/desktop/build/prepare-release.ts x.y.z  # bump the app and roll the changelog
pnpm exec vpx apps/desktop/build/release-notes.ts          # write release/RELEASE_NOTES.md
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
- **Do not edit `docs/protocol.md` without the schemas.** A test couples the English and
  Chinese protocol pages to `EVENT_TYPES` and `SIGNAL_RULE_IDS`.
- **Keep the docs bilingual.** English lives in `docs/`, Simplified Chinese in `docs/zh/`
  at the same relative path. `test/docs/i18n.test.ts` fails on a missing or orphan page.
- **Update user-visible docs in the same change.** A behaviour or design change updates the
  relevant guide in both languages; the user guide describes shipped behaviour, while
  Roadmap and Deferred hold everything else.
- **Internal plans stay out of the site.** `docs/plans/` is excluded by `srcExclude` and is
  not translated.
- **Update the decision log with the code.** A deferred or changed decision belongs in
  `docs/decisions.md` in the same change.
- **Changelog the user-visible change.** Add an entry to `docs/changelog.json` under
  `unreleased` with `kind`, `en` and `zh` in the same change; the site renders both
  languages from that one file. The `commit-msg` hook blocks a commit that stages
  `apps/desktop/{src,electron}` or `packages/*/src` without it. Use `[skip changelog]` for
  refactors, tests, docs, CI and build-only changes.
- **One version, one tag.** `apps/desktop/package.json` holds the app version;
  `docs/changelog.json` must have a dated release for it; the tag is `v<version>`. Use
  `prepare-release.ts`, never hand-edit one without the other. `pnpm test` enforces the pair.
- **The changelog is data.** `/changelog` and `/zh/changelog` render `docs/changelog.json`;
  do not add separate English or Chinese changelog pages.
- **The release runbook is `CONTRIBUTING.md`.** Follow it for version bumps, tagging and the
  draft release review.

## Package boundaries

| Package             | Owns                                                             | Must not                                  |
| ------------------- | ---------------------------------------------------------------- | ----------------------------------------- |
| `@veya/protocol`    | schemas, types, constants                                        | import any other `@veya/*`                |
| `@veya/runtime`     | page sensors, state, transport                                   | import React or Electron                  |
| `@veya/react`       | React bindings                                                   | own transport or DOM scanning             |
| `@veya/vite-plugin` | dev injection, JSX annotation                                    | import `vite` (it is inlined by Vite+)    |
| `@veya/cdp`         | CDP client: input, screenshots, accessibility, computed styles   | import Electron                           |
| `@veya/hub`         | sessions, evidence, commands, scenarios, visual comparison, HTTP | import Electron or MCP tools              |
| `@veya/signals`     | deterministic rules                                              | perform IO                                |
| `@veya/context`     | context compilation, budget, diffs                               | perform IO                                |
| `@veya/mcp`         | tool definitions and transports                                  | own session state                         |
| `@veya/cli`         | terminal client over the hub HTTP API and discovery file         | own transport, hub state or app lifecycle |
| `apps/desktop`      | Electron assembly                                                | contain product rules                     |

Only `apps/desktop` imports `electron`.

## Browser tests

There is no Playwright. The Electron shell is driven through the hub HTTP API, including
the visual comparison route; a CDP client runs inside the app. Cold starts belong in
`beforeAll` or the desktop bootstrap, never in a test body.
