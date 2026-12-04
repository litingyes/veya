# Veya Runtime Protocol 0.1

Every participant in Veya speaks this protocol: an instrumented app reports through it, the
hub stores and joins it, the MCP tools project it, and the agent reads it. The zod
definitions in `packages/protocol/src/` are the source of truth; this document is checked
against them in `packages/protocol/src/docs.test.ts`.

## Envelope

Every event is one envelope.

| Field          | Type                            | Meaning                                          |
| -------------- | ------------------------------- | ------------------------------------------------ |
| `id`           | string                          | Event identity, unique inside a session.         |
| `seq`          | integer                         | Monotonic order inside a session, starting at 0. |
| `sessionId`    | string                          | The session the event belongs to.                |
| `traceId`      | string                          | The user action this event descends from.        |
| `spanId`       | string                          | The work unit that emitted the event.            |
| `parentSpanId` | string?                         | The span that caused this one.                   |
| `t`            | integer                         | Epoch milliseconds.                              |
| `source`       | `runtime` \| `browser` \| `hub` | Which channel observed it.                       |
| `type`         | event type                      | One of the types below.                          |
| `payload`      | JSON object                     | Type specific fields.                            |

A trace is every envelope sharing a `traceId`, ordered by `seq`. That is the causal chain an
agent reads when it asks why the product did something.

## Sessions

A session is one instrumented page.

| Field       | Meaning                                            |
| ----------- | -------------------------------------------------- |
| `id`        | Session identity.                                  |
| `url`       | Page URL at hello.                                 |
| `route`     | Page route at hello.                               |
| `title`     | Page title, when known.                            |
| `mode`      | `human`, `agent` or `managed`.                     |
| `origin`    | `host` when the window created it, else `runtime`. |
| `channel`   | Runtime and CDP status.                            |
| `viewport`  | Page viewport at hello.                            |
| `startedAt` | Epoch milliseconds.                                |

The desktop app opens a human product window and an agent product window with its own persistent profile. The preload reports the window kind and the session id the host assigned; the runtime writes both into `session.mode` and `session.id`.

A session belongs to a window. The host creates it before the page loads, with `channel.runtime: false` and CDP evidence only. When a runtime starts in that page it sends `session.hello` with the same id and the hub upgrades the session in place: `channel.runtime` becomes `true`, and the existing CDP events and outline stay. A page load without a host (a browser tab) creates a session with its own id; a newer session for the same `url` and `mode` replaces the previous one, and the hub marks the old session `replacedBy`.

## Event types

| Type                        | Source             | Payload                                                       |
| --------------------------- | ------------------ | ------------------------------------------------------------- |
| `session.hello`             | runtime            | `route`, `viewport`, `framework`, `channel`                   |
| `session.replaced`          | hub                | `reason`, `previousSessionId`                                 |
| `interaction.started`       | runtime            | `kind` (`click`, `input`, `submit`, `key`), `target`, `label` |
| `interaction.completed`     | runtime            | `durationMs`, `outcome` (`ok`, `blocked`)                     |
| `state.changed`             | runtime            | `id`, `path`, `previous`, `current`                           |
| `network.request.started`   | runtime \| browser | `requestId`, `method`, `url`, `resourceType`                  |
| `network.request.completed` | runtime \| browser | `requestId`, `status`, `durationMs`, `size`                   |
| `network.request.failed`    | runtime \| browser | `requestId`, `message`, `durationMs`                          |
| `component.mounted`         | runtime            | `componentId`, `type`, `source`                               |
| `component.unmounted`       | runtime            | `componentId`                                                 |
| `error.uncaught`            | runtime \| browser | `message`, `stack`, `componentId`                             |
| `error.console`             | runtime \| browser | `level`, `message`                                            |
| `navigation.committed`      | browser            | `from`, `to`                                                  |
| `navigation.failed`         | browser            | `url`, `code`, `description`                                  |
| `human.feedback`            | runtime            | `target`, `note`, `artifactId`                                |
| `signal.raised`             | hub                | `signalId`, `rule`, `severity`                                |
| `cdp.detached`              | hub                | `reason`                                                      |

## Components

A component node is what the app says about itself, not what the DOM looks like.

| Field                                      | Meaning                                                           |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `id`                                       | Semantic identity, from `<AgentComponent id>`.                    |
| `type`                                     | Component name, from the compiled marker or the React boundary.   |
| `purpose`                                  | Why the component exists, from `<AgentComponent purpose>`.        |
| `role`                                     | `primary-action`, `navigation`, `content`, `status` or `form`.    |
| `status`, `visible`, `disabled`, `loading` | Runtime state at capture time.                                    |
| `dataStatus`                               | `idle`, `loading`, `ready` or `error`.                            |
| `source`                                   | `{ file, line, column? }` from the build, or `null` when unknown. |
| `children`                                 | Nested components, in render order.                               |

`source: null` is a fact, not a gap to fill in. Rule `R008` reports components the build
never annotated.

## Page outline

A page without the runtime still has structure. `snapshot.outline` is a flat, capped list of
the visible elements the host can prove from the DOM: role, accessible name, text, selector,
bounds and control state. It is heuristic, not the DOM; a selector is a best-effort locator,
and `data-veya-id` is the only stable identity.

The outline holds at most 80 elements by default (200 maximum). It is the black-box
counterpart of the component tree: components say what the app means, the outline says what
the page shows.

## Snapshot

`inspect` returns a snapshot: protocol version, session, capture time, URL and route,
viewport, the component tree, the page outline, the business state keyed by state id,
diagnostics, and the channel status (`{ runtime, cdp }`).

Diagnostics carry the errors seen, a console error count, failed and slow requests, the
pending request count, and the web performance entries the runtime measured.

## Context document

`veya_context` returns a `ContextDocument`, a projection over the session's snapshot history and event stream. It is not an event and adds no event types.

A baseline (`baseline: true`) is returned without `since`; a diff (`baseline: false`) is returned with a cursor from a previous response. Both carry `signals` as current failing findings, not a delta.

| Field                | Baseline | Diff | Meaning                                                                            |
| -------------------- | -------- | ---- | ---------------------------------------------------------------------------------- |
| `cursor`             | yes      | yes  | Cursor for the next call.                                                          |
| `generatedAt`        | yes      | yes  | Compilation time.                                                                  |
| `baselineReason`     | optional | no   | `cursor_unavailable` when the supplied cursor was not found.                       |
| `since`              | no       | yes  | The cursor passed by the caller.                                                   |
| `budget`             | yes      | yes  | `maxBytes`, exact UTF-8 `usedBytes` and `truncated`.                               |
| `page`               | yes      | yes  | Snapshot time, URL, route, title, mode, viewport, channel and last probe viewport. |
| `capabilities`       | yes      | yes  | `evidence` (`black-box`/`white-box`) and which evidence sections exist.            |
| `signals`            | yes      | yes  | Current failing signals with evidence.                                             |
| `outline`            | yes      | no   | The page outline that exists without the runtime.                                  |
| `components`         | yes      | no   | Flat pre-order component outlines with `parentId` and `source`.                    |
| `state`              | yes      | no   | Business state packed by top-level state id.                                       |
| `diagnostics`        | yes      | no   | Counters, failed and slow requests, errors and performance.                        |
| `events`             | yes      | no   | Recent event summaries.                                                            |
| `changes.components` | no       | yes  | `added`, `removed` and `changed`.                                                  |
| `changes.state`      | no       | yes  | `path`, `previous` and `current`.                                                  |
| `changes.events`     | no       | yes  | Event summaries after `since`.                                                     |
| `omitted`            | yes      | yes  | Omitted candidate counts by section.                                               |
| `next`               | yes      | yes  | Tool calls that return the omitted material.                                       |

A cursor is opaque and session-scoped. It points at a snapshot in a bounded history, 32 points by default. An unknown, expired or other-session cursor returns a baseline with `baselineReason: "cursor_unavailable"`; it is not an error.

The budget is UTF-8 bytes of compact JSON. `usedBytes` is exact, `truncated` says whether anything was left out, and the brief is packed by priority: failing signals, problem components, state, diagnostics, navigation components, recent events and the remaining components.

`components` omits `bounds`, `props` and `children`; `source: null` is preserved as a fact. `events` are summaries with `seq`, `t`, `type`, `traceId` and `summary`, not event payloads. The brief never probes: layout signals reuse the last probe, and `page.probe` reports its viewport when one exists.

The document is additive in protocol 0.1. No event type and no `PROTOCOL_VERSION` changed.

## Signals

A signal is a deterministic finding with evidence. `status` is `pass` or `fail`; `severity`
is `critical`, `high`, `medium` or `low`; `evidence` points at the trace, component, source
file, request or artefact that proves it.

| Rule   | Title                              | Severity |
| ------ | ---------------------------------- | -------- |
| `R001` | Uncaught error                     | critical |
| `R002` | Console error                      | medium   |
| `R003` | Failed request                     | high     |
| `R004` | Stuck loading                      | high     |
| `R005` | Horizontal overflow                | medium   |
| `R006` | Interactive control without a name | medium   |
| `R007` | Low text contrast                  | low      |
| `R008` | Component without source mapping   | low      |
| `R009` | Reference design mismatch          | medium   |

## Commands

A command is one of `navigate`, `click`, `resize`, `screenshot` or `perform`, optionally with
`target`, `value`, `steps` and `timeoutMs`.

`perform` runs an ordered step list. A step is either `{ "kind": "click", "target" }` or
`{ "kind": "expect", "expect": { "events", "state" } }`. The list starts with a click,
contains at least one expect and holds at most 12 steps. An expect step waits for event
types in the most recent click's trace and for current dotted state paths to match. The
first unmet expectation stops the list.

A command result reports `ok`, the action, the `traceId` the last click produced, the events
observed while verifying, the state changes among them, per-step outcomes, any evidence
artefacts, and an error with a stable `code` and the failing `stepIndex`. `perform` answers
`ok: true` only when every expectation held; a click that lands is not a product behaviour
that works. `timeoutMs` is the wait budget for each expect step, not the whole list.

## Scenarios

A scenario is a named document accepted by `POST /v1/sessions/:id/scenario`, not a new wire
message. It holds `navigate`, `resize`, `click`, `expect` and `screenshot` steps. The hub
compiles it to the commands above — a click and its expectations become one `perform`; the
other steps map one-to-one — then runs the compiled list in order against one session.

Every click needs at least one `expect` before the next click or the next `navigate`,
`resize` or `screenshot`; an `expect` appears only inside such a group. A group holds at
most 12 steps, the document at most 24 steps and 12 screenshots. `timeoutMs` is 1–60
seconds (default 10) and is the wait budget for each expect and for the navigation
readiness wait. After a `navigate` the runner waits for a new `session.hello`, a
`navigation.committed` event or a fresh snapshot before the next step; if none arrives it
reports `navigate_timeout`.

The report has `ok`, the name and session, `startedAt`/`finishedAt`, the executed steps
(`index`, `kind`, `ok`, `traceId`, `artifactId`, `label`, `missing`, `error`) and the first
`error` with the scenario `stepIndex`. Execution stops at the first failure, so later
steps are absent. The report is not an event, adds no event type and is not stored on the
session; `traceId` and `artifactId` are the evidence handles.

## Visual comparison

The desktop app keeps one hidden reference window. `POST /v1/sessions/:id/visual` loads a
reference page in that window and compares it with the live page at the same viewport. The
reference window has its own in-memory profile and never registers a session: the preload
marks it `reference`, and the runtime stays inert in that window.

A request is:

```json
{
  "reference": "http://127.0.0.1:5173/?reference=1",
  "targets": [
    {
      "target": "[data-veya-id=\"dashboard.revenue\"] .muted",
      "compareText": false
    }
  ],
  "viewport": { "width": 1440, "height": 900 },
  "timeoutMs": 10000,
  "tolerancePx": 1
}
```

`reference` is an http(s) URL. `targets` holds 1–12 entries; each target is a semantic
`data-veya-id` or a CSS selector, with optional `properties` (the computed CSS properties
to compare; a curated visual set by default) and `compareText` (default false). `viewport`
defaults to 1440×900; `timeoutMs` is the total load and settle budget (default 10000,
maximum 30000); `tolerancePx` is the geometry tolerance (default 1, maximum 8). The live
window is resized to the viewport, like a layout probe. The reference page is loaded fresh
for every comparison.

The probe returns, for each page, the CSS custom properties computed on the document root
(up to 200 names, `tokensTruncated` when there are more), and for each target its found
flag, bounds, the requested computed styles, optional text, the closest `data-veya-id` and
the closest `data-veya-loc`. The comparison is numeric: tokens by name; styles by exact
computed string; bounds by x/y/width/height within `tolerancePx`; text only when requested.
A target missing on either side is a mismatch. The live and reference actual viewports
(width, height, dpr) must match; otherwise the report carries
`error.code: "viewport_mismatch"` and no target comparison.

A report has `ok`, the reference URL, the requested viewport, the comparison time,
per-target `status` (`match`, `difference`, `missing_live`, `missing_reference` or
`missing_both`), `componentId` and `source` for the live side, `differences` with `kind`
(`style`, `geometry`, `text` or `missing_target`), `property`, `expected` and `actual`, the
token changes (`changed`, `missing`, `extra`, `truncated`), the `mismatches` count (target
differences plus changed and missing tokens; extra tokens are informational), two
screenshot artefact ids (`artifacts.live`, `artifacts.reference`), and an optional `error`
with a stable `code`. `ok` is true only when there is no error and no mismatch. Errors are
`host_unavailable`, `reference_unavailable`, `reference_timeout`, `live_unavailable`,
`probe_failed`, `capture_failed`, `viewport_mismatch` and `visual_failed`.

The report is not an event and adds no event type. It is stored as the session's last
completed visual comparison and is available in `GET /v1/sessions/:id` as `visual`; a
comparison that ends in an error does not replace the last completed report. Rule `R009`
reports a difference from the last completed comparison.

## Compatibility

`PROTOCOL_VERSION` is `0.1`. The hub accepts a session whose protocol major matches and
records a mismatch in the session channel instead of dropping evidence.
