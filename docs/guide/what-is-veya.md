---
title: What is Veya?
description: An agent development environment where the running application is the subject, and every finding carries evidence.
---

# What is Veya?

Veya is an **agent development environment**: the runtime an agent uses to understand, experience, evaluate and improve the software it is writing.

An agent that wrote a screen can still be unable to answer basic questions about it:

- What is this component for?
- What state is it in, and what put it there?
- Which request feeds it?
- Why did it stay in a loading state?
- Which file should I change?

A screenshot carries pixels. A source tree carries intent. Neither carries what the product actually did. Veya closes that gap by making the running application the subject.

## The three gaps

1. **Intent.** A screenshot does not say what a screen was supposed to do.
2. **Diagnosis.** A failed state does not say which component, request, state transition or source line produced it.
3. **Verification.** After a change, did the product actually behave differently?

Veya answers all three in one environment because the app hosts the browser, the evidence store, the signal rules and the agent interface.

## What runs where

| Surface         | Package or app                                      | What it does                                                                                                     |
| --------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Desktop app     | `apps/desktop`                                      | Hosts the human and agent product windows, console, hub, MCP endpoint and CDP connections.                       |
| Runtime SDK     | `@veya/runtime`, `@veya/react`, `@veya/vite-plugin` | Development-only sensors inside the page: components, state, interactions, network, errors and source locations. |
| Agent interface | `@veya/mcp`                                         | Fourteen MCP tools over Streamable HTTP at `http://127.0.0.1:7317/mcp`, plus a CLI over the same hub.            |
| Quality         | `@veya/signals`                                     | Deterministic rules R001–R009 with evidence.                                                                     |

The product windows are real Chromium windows owned by the app. The human window uses the default profile; the agent window uses its own persistent profile. CDP reports what each page is; the runtime SDK reports what it means. The hub joins both channels into one session per window.

## The loop

```text
click in the product
  → interaction.started        runtime, with a trace id
  → network.request.completed  runtime, status and duration
  → state.changed              runtime, only the keys that moved
  → snapshot                   component tree with source locations
        ↓
   hub evidence store (JSONL + artefacts)
        ↓
   signals R001–R009 (deterministic, evidence attached)
        ↓
   context compiler — budgeted brief, cursor for the next diff
        ↓
   MCP → the agent reads the chain and edits the source
```

A trace is every event sharing a `traceId`, ordered by sequence. It is the causal chain an agent reads when it asks why the product did something.

`veya_visual` adds a reference comparison to the same loop: it loads a reference page in a hidden window, compares tokens, computed CSS, geometry and optional text at the same viewport, and reports `R009` when the live page differs.

`veya_scenario` saves the flow itself: a named JSON document of navigate, resize, click-and-expect and screenshot steps, compiled to the protocol's commands and re-run after a change. It stops at the first failed verification and returns per-step trace ids and screenshots.

## Who it is for

- **Developers running coding agents** who are tired of an agent declaring a UI finished from a screenshot.
- **Agent tooling authors** who need a stable runtime protocol instead of reverse engineering a browser.
- **Teams** who want deterministic, evidence-backed product checks in the same loop as code generation.

## What it does

- Opens a human product window and an agent product window with separate persistent profiles.
- Registers each product window as a session tagged `human` or `agent`; a page without the runtime is a black-box session, and the runtime upgrades it in place.
- Reports components with source locations, business state, interactions, network, errors and diagnostics.
- Captures CDP evidence: screenshots, geometry, accessibility names and viewport probes.
- Stores events and artefacts, and evaluates R001–R009.
- Exposes fourteen MCP tools over HTTP and a CLI over the same hub.
- Compares the live page with a reference page at the same viewport: tokens, computed CSS, geometry and optional text, with source locations and screenshots.
- Verifies an ordered click-and-expect step list as one action result.
- Runs a saved scenario: navigate, resize, verified click-and-expect groups and screenshots, compiled to protocol commands.
- Compiles a budgeted context brief with incremental diffs.
- Renders a console with session, timeline, components, agent context, signals and the last reference comparison.

## What it does not do

- It is not a Chromium fork and does not drive your everyday browser profile.
- Any page the app opens creates a session. A Vite + React app with the plugin upgrades that session to the white-box channel; a page without it stays black-box: page outline, network, console, screenshot and input, but no component tree, business state or source mapping.
- There is no LLM visual or UX judge. Signals are deterministic; judgement is a later, separate layer.
- There is no pixel-level visual diff and no design-file import. The reference comparison is numeric and needs a reachable reference page.
- There is no fault injection or state-space exploration yet.
- The macOS build is ad-hoc signed and not notarized; there is no Windows/Linux build, auto-update or published npm package.
- The app installs `veya` on first launch; the source entrypoint (`pnpm exec vpx packages/cli/src/bin.ts`) still works in this checkout.
- There is no Fast Refresh: Vite+ inlines Vite, so `@vitejs/plugin-react` cannot resolve against it and the Veya plugin stays self-contained. Saving a file reloads the page.

::: info Design records and shipped behaviour
The [design documents](/rfc/0001-app-as-runtime) record the architecture and the decisions behind it. The user guide describes what the current code actually does. When they differ, treat this guide as the behaviour reference and the decision log as the design record.
:::

## Next

- [Get the demo running](/guide/getting-started)
- [Instrument your own app](/guide/instrument-your-app)
- [Connect an agent over MCP](/guide/mcp)
- [Run a scenario](/guide/scenarios)
- [Read the runtime protocol](/protocol)
