# veya

**An agent development environment: software that can explain itself to agents.**

An agent that wrote a screen still cannot answer: what is this component for, what state is
it in, which request feeds it, and which file should change. Veya closes that gap. The
desktop app is the runtime: its own Chromium opens two copies of the product under
development, one for a person and one for an agent with its own profile; a runtime SDK
reports structure, state and events from inside the page, CDP reports what the page
actually is, the hub joins both into one evidence stream, a context compiler turns that
evidence into a budgeted brief, and an MCP endpoint hands the result to any agent.

## What exists today

| Layer                                                            | Package             | State                   |
| ---------------------------------------------------------------- | ------------------- | ----------------------- |
| Protocol (events, snapshots, signals, commands)                  | `@veya/protocol`    | done, 52 tests          |
| In-app sensor core                                               | `@veya/runtime`     | done, 32 tests          |
| React boundaries and state bridge                                | `@veya/react`       | done, 7 tests           |
| Vite injection and JSX source annotation                         | `@veya/vite-plugin` | done, 9 tests           |
| CDP client over an injectable target                             | `@veya/cdp`         | done, 11 tests          |
| Sessions, evidence store, commands, scenarios, visual comparison | `@veya/hub`         | done, 40 tests          |
| Deterministic signals R001–R009                                  | `@veya/signals`     | done, 11 tests          |
| Budgeted context brief and diffs                                 | `@veya/context`     | done, 21 tests          |
| Fourteen MCP tools over Streamable HTTP                          | `@veya/mcp`         | done                    |
| CLI over the hub HTTP API and discovery file                     | `@veya/cli`         | done                    |
| macOS app bundle and GitHub Release                              | `apps/desktop`      | built, ad-hoc signed    |
| Electron console, human and agent windows                        | `apps/desktop`      | built, acceptance green |
| Instrumented dashboard fixture                                   | `apps/demo`         | done, 4 tests           |

`pnpm check` is green: formatting, lint, type check, the unit tests, the bilingual docs check and the docs build. `pnpm test:e2e` drives a real Electron app through the whole loop.

Any page the app opens is a session. Without the runtime it is black-box: title, route,
viewport, a capped DOM outline, network, console and CDP actions. When a runtime greets with
the same session id, the hub upgrades that session in place; components, business state and
source appear without losing the black-box evidence.

## Getting started

```bash
pnpm install
pnpm check          # vp check (fmt, lint, typecheck) and vp test
pnpm dev            # the environment: hub, MCP endpoint, human and agent windows
pnpm dev:demo       # in any order: the product under development on 127.0.0.1:5173
pnpm exec vpx packages/cli/src/bin.ts status   # the CLI reads ~/.veya/runtime.json
```

`pnpm dev` is ready as soon as the hub answers; both product windows retry every second
until the app under development is listening, so start the two in whichever order suits.

A macOS build can be downloaded from Releases: unzip
`Veya-<version>-macos-arm64.zip` (or open the dmg), move `Veya.app` to Applications, and
open it. Each release also carries `SHA256SUMS.txt`. The first launch installs the `veya`
command, writes `~/.veya/runtime.json`, and starts the MCP endpoint. It requires macOS 13
or later on Apple Silicon, is ad-hoc signed, and is not notarized; see
[Install the app](docs/guide/install.md) for the Gatekeeper step.

Point an MCP client at the running app:

```json
{
  "mcpServers": {
    "veya": { "url": "http://127.0.0.1:7317/mcp" }
  }
}
```

The tools are `veya_sessions`, `veya_capabilities`, `veya_survey`, `veya_context`,
`veya_inspect`, `veya_state`, `veya_events`, `veya_trace`, `veya_signals`, `veya_visual`,
`veya_screenshot`, `veya_perform`, `veya_scenario` and `veya_navigate`. Without
a `sessionId`, the tools use the newest agent session, so an agent navigating does not
touch the human window; pass the human session id to read or act on it. The app serves MCP
over HTTP; `@veya/mcp` also exports `serveMcpStdio` for embedders, but no CLI wraps it in
this checkout.

## The loop

```
click in the product
  → interaction.started        (runtime, with a trace id)
  → network.request.completed  (runtime, status and duration)
  → state.changed              (runtime, only the keys that moved)
  → snapshot                   (component tree with source locations)
        ↓
   hub evidence store (JSONL + artefacts)
        ↓
   signals R001–R009 (deterministic, evidence attached)
        ↓
   context compiler → budgeted brief, cursor for the next diff
        ↓
   MCP → the agent reads the chain and edits the source
```

`veya_visual` adds a reference comparison to the same loop: a hidden window loads a
reference page at the same viewport, compares design tokens, computed CSS, geometry and
optional text, stores live/reference screenshots, and reports `R009` when the pages differ.

`veya_scenario` saves the flow itself: a named JSON document of navigate, resize,
click-and-expect and screenshot steps compiles to the protocol's commands, runs after a
change, stops at the first failed verification and returns per-step trace ids and
screenshots.

## Principles

1. **Agent-native, not AI-enhanced.** Context, evidence and actions are designed for a
   reader that never sees a pixel.
2. **Runtime first.** The application as it runs is the subject, not its source tree.
3. **Context is everything.** Small, incremental, source-linked briefs beat screenshots and
   full snapshots.
4. **Evidence before judgement.** Every signal carries the trace, component, request or
   artefact that proves it.
5. **Closed loop.** Find, locate, fix, re-run, verify.

## Documentation site

The public docs are VitePress pages in `docs/`: English at the root, Simplified Chinese
under `docs/zh/`.

```bash
pnpm docs:dev       # http://127.0.0.1:5175
pnpm docs:build     # static site in docs/.vitepress/dist
pnpm docs:preview   # serve the production build
```

`pnpm check` runs the English/Chinese parity test and the production docs build, so a
missing translation or a dead link fails the check. `.github/workflows/docs.yml` builds
and deploys the site to GitHub Pages when a GitHub Release is published; set the Pages
source to GitHub Actions.

## Documentation

- `docs/index.md` — the documentation home (English; Chinese at `docs/zh/index.md`)
- `docs/guide/` — the user guide (English; Chinese under `docs/zh/guide/`)
- `docs/changelog.json` — the bilingual changelog rendered at `/changelog` and `/zh/changelog`
- `docs/rfc/0001-app-as-runtime.md` — why the app owns the runtime
- `docs/protocol.md` — the wire protocol, checked against the schemas in tests
- `docs/decisions.md` — the decision log, including what is deferred
- `docs/roadmap.md` — M0 to M3
- `CONTRIBUTING.md` — development, changelog and release process
- `AGENTS.md` — how to work in this repository
- `PRODUCT.md` — who this is for and what it deliberately does not do

## Status

pre-1.0, pre-release, not published to npm. The changelog is at
[the documentation site](https://litingyes.github.io/veya/changelog). A macOS app (ad-hoc
signed, not notarized) is built into `release/` and published as a draft GitHub Release by
the release workflow. The loop is verified end to end: any page is a black-box session, an
instrumented Vite + React app upgrades it in place with components and source locations,
the hub joins evidence, signals name the planted defects, and `perform` runs an ordered
click-and-expect list, stopping at the first unmet expectation with its step index.
`veya_visual` compares the live page with a reference page in a hidden window: design
tokens, computed CSS, geometry and optional text, with source locations and screenshots,
and a failing `R009` in the brief. `veya_scenario` runs a saved flow of navigate, resize,
click-and-expect and screenshots compiled to the same commands, with a per-step report
that stops at the first failed verification. See `docs/decisions.md` for what is deferred.

Licensed under Apache-2.0.
