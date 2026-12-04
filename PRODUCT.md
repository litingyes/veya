# PRODUCT.md

## What Veya is

An **agent development environment**: the runtime an agent uses to understand, experience,
evaluate and improve the software it is writing.

Positioning:

> Your agent wrote the screen. This is how it finds out what the screen does.

## Who it is for

- **Developers running coding agents** who are tired of the agent declaring a UI finished
  from a screenshot.
- **Agent tooling authors** who need a stable runtime protocol instead of reverse
  engineering a browser.
- **Teams** who want deterministic, evidence-backed product checks in the same loop as
  code generation.

## Surfaces

1. **Desktop app** — the environment: human and agent product windows, a hidden reference window, console, hub, MCP endpoint.
2. **Runtime SDK** — `@veya/runtime`, `@veya/react`, `@veya/vite-plugin`, development only.
3. **Agent interface** — `@veya/mcp` over Streamable HTTP, and `@veya/cli` over the same hub HTTP API for terminals and scripts.
4. **Agent context** — `@veya/context`, the budgeted brief and incremental diff an agent reads by default.
5. **Quality** — `@veya/signals`, deterministic rules with evidence.
6. **Reference comparison** — `veya_visual`, numeric differences in tokens, computed CSS and geometry against a reference page, with screenshots.
7. **Verified scenarios** — `veya_scenario` and `veya scenario`: a named JSON flow of navigate, resize, click-and-expect and screenshot steps compiles to the protocol's commands and returns a per-step report.

## Goals

- An agent can explain one user action from click to final state, with source locations.
- An agent gets a page outline and CDP evidence for a page with no SDK, and the same session becomes white-box when the runtime is present.
- An agent discovers the running app from a local file and drives it from a terminal without a client library.
- An agent gets a small, source-linked brief by default and only what changed on the next read.
- A defect is reported with proof: trace, component, request, source file, artefact.
- A performed action is verified by product behaviour, not by the fact that a click landed.
- An agent can compare the running screen with a reference build, with design tokens and computed CSS, and see what differs.
- An agent can save a verified flow as a scenario, re-run it after a change, and read the first failed step with its evidence.
- The same evidence serves the human console and the agent interface.
- An agent navigates and acts in its own window, with its own profile, without hijacking the human window.

## Non-goals for v0.1

- A Chromium fork, or taking over the user's own browser and profile.
- Any page that is not a Vite + React app with the plugin installed (those degrade to
  black-box and say so).
- LLM visual or UX judges. Deterministic signals first; judgement later and separately.
- Pixel-level visual diff and design-file import. The reference comparison is numeric and needs a reachable reference page.
- Fault injection and state-space exploration.
- Windows and Linux packaging, notarization and auto-update. macOS gets an ad-hoc, unsigned GitHub Release.
- Publishing any package to npm.

## Principles

1. **Agent-native, not AI-enhanced.** Design for a reader without eyes.
2. **Runtime first.** The running application is the subject.
3. **Context is everything.** Incremental, source-linked, and small by default.
4. **Evidence before judgement.** No finding without proof attached.
5. **Closed loop.** Finding a defect is only useful if the fix can be verified.

## Status

pre-1.0, pre-release. Not published. Release notes are in the
[changelog](https://litingyes.github.io/veya/changelog); see `docs/decisions.md` for what
is deferred and why.
