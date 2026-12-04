---
title: Scenarios
description: Save a verified flow as a JSON document that compiles to protocol commands and runs through MCP or the CLI.
---

# Scenarios

A scenario is a saved, verified flow: navigate, resize, click-and-expect groups and screenshots in one named document. `veya_scenario` runs it over MCP and `veya scenario --file` runs it from a terminal; both reach the same hub route and get the same per-step report.

Use a scenario when the flow should be repeatable — after a fix, after a refactor, before handing work back. Use `veya_perform` for one ad-hoc click-and-expect list on the page that is already open.

## The document

```json
{
  "name": "Create a project",
  "description": "Open the dialog, capture it, close it and verify the state.",
  "timeoutMs": 5000,
  "steps": [
    { "kind": "navigate", "url": "http://127.0.0.1:5173/" },
    { "kind": "resize", "width": 1280, "height": 800 },
    { "kind": "click", "target": "project.create" },
    {
      "kind": "expect",
      "expect": { "state": { "dashboard.dialogOpen": true } }
    },
    { "kind": "screenshot", "label": "dialog-open" },
    { "kind": "click", "target": "dialog.cancel" },
    {
      "kind": "expect",
      "expect": {
        "events": ["state.changed"],
        "state": { "dashboard.dialogOpen": false }
      }
    }
  ]
}
```

`name` is required; `description` is metadata for humans. `timeoutMs` is the wait budget for each expect step and for the navigation readiness wait; the default is 10000 and the maximum is 60000.

## Steps

| Kind         | Fields                            | What it does                                                                                          |
| ------------ | --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `navigate`   | `url`                             | Loads an http(s) URL in the window that owns the session. The next step waits until the page reports. |
| `resize`     | `width`, `height`                 | Sets the window content size; the window stays there.                                                 |
| `click`      | `target`                          | Clicks a `data-veya-id` or a CSS selector.                                                            |
| `expect`     | `expect.events?`, `expect.state?` | Waits for event types in the last click's trace and for dotted state paths to match.                  |
| `screenshot` | `label?`                          | Captures a full-page PNG into the evidence store and returns its artifact id.                         |

An `expect` is always attached to the click before it. `events` are matched inside that click's trace; state paths are read from the current snapshot.

## The verification rule

Every click must be followed, before the next click or the next `navigate`, `resize` or `screenshot`, by at least one `expect`. An `expect` may only appear inside such a group.

The rule is the same principle as `perform`: a click that lands is not a behaviour that worked. A document that clicks twice without checking the first result is rejected before the page is touched.

A click group holds at most 12 steps — one click plus its expectations — because it compiles to one `perform`.

## What it compiles to

The hub adds no command kind. It compiles the document to the commands the protocol already has:

| Scenario               | Compiled command                                          |
| ---------------------- | --------------------------------------------------------- |
| `navigate`             | `{ "kind": "navigate", "value": "<url>" }`                |
| `resize`               | `{ "kind": "resize", "value": "<width>x<height>" }`       |
| `screenshot`           | `{ "kind": "screenshot" }`                                |
| click plus its expects | `{ "kind": "perform", "steps": [...], "timeoutMs": ... }` |

The compiled list runs in order against one session. The protocol stays 0.1: no new command and no new event type.

## Run it

Over MCP, without a `sessionId` the tool uses the newest agent session, so the human window stays untouched:

```json
{
  "tool": "veya_scenario",
  "arguments": {
    "name": "Create a project",
    "timeoutMs": 5000,
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": { "state": { "dashboard.dialogOpen": true } }
      }
    ]
  }
}
```

From a terminal:

```bash
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json --json
```

The installed `veya` command takes the same flags. The file is validated before the scenario request, so a malformed document exits 3 without touching the page.

## The report

```json
{
  "ok": false,
  "name": "Create a project",
  "sessionId": "ses_...",
  "startedAt": 1796312480403,
  "finishedAt": 1796312481403,
  "steps": [
    { "index": 0, "kind": "click", "ok": true, "traceId": "trc_12" },
    { "index": 1, "kind": "expect", "ok": true, "traceId": "trc_12" },
    {
      "index": 2,
      "kind": "screenshot",
      "ok": true,
      "artifactId": "shot_4",
      "label": "dialog-open"
    },
    {
      "index": 3,
      "kind": "expect",
      "ok": false,
      "missing": ["state:dashboard.projectCount"]
    }
  ],
  "error": {
    "code": "expectation_timeout",
    "message": "Expected state:dashboard.projectCount but never observed it",
    "stepIndex": 3,
    "missing": ["state:dashboard.projectCount"]
  }
}
```

- `steps` holds the executed steps only, in order. Execution stops at the first failure, so later steps are absent.
- `index` and `error.stepIndex` are 0-based indexes in the scenario document, not in the compiled `perform`.
- `traceId` is the handle for `veya_trace`; `artifactId` is the handle for `/v1/artifacts/<id>`.
- The report is not stored on the session. Read the trace, events or artifact for the evidence.

### Error codes

| Code                          | Meaning                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------- |
| `expectation_timeout`         | An expect step did not hold within `timeoutMs`; `missing` names the unmet checks. |
| `action_unavailable`          | The click target was not found or could not be clicked.                           |
| `unsupported_without_runtime` | A state expectation on a black-box page; the report points at the expect step.    |
| `host_unavailable`            | `navigate`, `resize` or `screenshot` needs a window; a standalone hub has none.   |
| `navigate_timeout`            | The page loaded but did not report a navigation within `timeoutMs`.               |
| `command_failed`              | A command threw, for example a failed screenshot capture.                         |

An invalid document is a 400 from the hub route — a usage error from the CLI — not a report. The CLI exits 1 when a valid document does not verify.

## Limits

- 24 steps per scenario and 12 screenshots.
- 12 steps per click group (one click plus expectations).
- `timeoutMs` is between 1000 and 60000; the default is 10000.
- A resize must be within 320–2560 by 240–1600.

`veya_capabilities` reports the step limit as `limits.scenarioSteps`.

## Concurrency and side effects

A scenario is a sequence of ordinary commands on one window. Two flows against the same session at the same time interleave; commands are not serialised. Run one at a time, like `veya_perform` and `veya_visual`.

`resize` leaves the window at that size. `navigate` reloads the page; the session survives the reload. `screenshot` captures the full page, not just the viewport.

State expectations need the runtime. On a black-box page use `events` expectations and selectors from `veya_survey`, or run the scenario against an instrumented build.

## What a scenario is not

No loops, conditionals, variables or templating. No visual comparison inside a scenario; call `veya_visual` separately. No LLM judgement: a scenario compiles to deterministic commands.

## Next

- [MCP for agents](/guide/mcp)
- [The CLI](/guide/cli)
- [Signals](/guide/signals)
