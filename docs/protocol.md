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

## Snapshot

`inspect` returns a snapshot: protocol version, session, capture time, URL and route,
viewport, the component tree, the business state keyed by state id, diagnostics, and the
channel status (`{ runtime, cdp }`).

Diagnostics carry the errors seen, a console error count, failed and slow requests, the
pending request count, and the web performance entries the runtime measured.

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

## Commands

A command is one of `navigate`, `click`, `resize`, `screenshot` or `perform`, optionally with
`target`, `value`, `expect` (`{ events, state }`) and `timeoutMs`.

A command result reports `ok`, the action, the `traceId` it produced, the events observed in
that trace, the state changes, any evidence artefacts, and an error with a stable `code`
when the expectation was not met. `perform` answers `ok: true` only when the observed events
and state match the expectation; a click that lands is not a product behaviour that works.

## Compatibility

`PROTOCOL_VERSION` is `0.1`. The hub accepts a session whose protocol major matches and
records a mismatch in the session channel instead of dropping evidence.
