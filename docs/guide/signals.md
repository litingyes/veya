---
title: Signals
description: The deterministic rules R001–R009, their evidence, and what each one needs.
---

# Signals

A signal is a deterministic finding with evidence. Every evaluation returns one entry per rule instance with `status: "pass"` or `status: "fail"`. Only failures carry evidence.

A signal has:

| Field      | Meaning                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `id`       | Stable id for this finding.                                                                           |
| `rule`     | `R001`–`R009`.                                                                                        |
| `severity` | `critical`, `high`, `medium` or `low`.                                                                |
| `status`   | `pass` or `fail`.                                                                                     |
| `title`    | The rule title.                                                                                       |
| `summary`  | What was observed, including the numbers when relevant.                                               |
| `fixHint`  | The repair the rule expects.                                                                          |
| `evidence` | Trace id, component id, source location, request id, artefact id or selector that proves the finding. |

Signals are not a score and not an LLM judgement. They are rules over the evidence the app has already collected.

## Rules

| Rule | Title                              | Severity | What triggers a failure                                                                                                                                       |
| ---- | ---------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R001 | Uncaught error                     | critical | An `error.uncaught` event. Evidence includes the trace, the component and its source location when known.                                                     |
| R002 | Console error                      | medium   | An `error.console` event. Evidence points at the trace.                                                                                                       |
| R003 | Failed request                     | high     | A request with a failing status or a transport error, recorded in diagnostics. Evidence carries the request id.                                               |
| R004 | Stuck loading                      | high     | Requires the runtime: a failed request exists and a component is still `loading` or `dataStatus: "loading"`. Without the runtime it passes as not applicable. |
| R005 | Horizontal overflow                | medium   | The page scrolls horizontally at the probed viewport. The hub stores a screenshot when it detects overflow.                                                   |
| R006 | Interactive control without a name | medium   | The accessibility probe finds an interactive control with no accessible name.                                                                                 |
| R007 | Low text contrast                  | low      | A contrast sample is below 4.5:1.                                                                                                                             |
| R008 | Component without source mapping   | low      | Requires the runtime: a reported component has `source: null`. Without the runtime it passes as not applicable.                                               |
| R009 | Reference design mismatch          | medium   | A completed `veya_visual` comparison found a token, style, geometry, text or missing-target difference.                                                       |

## What each rule needs

| Rule       | Source                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| R001, R002 | Runtime events. No probe needed.                                                                                                  |
| R003       | Snapshot diagnostics. No probe needed.                                                                                            |
| R004       | Snapshot diagnostics and component state; not applicable without the runtime.                                                     |
| R005, R006 | A viewport probe: `veya_signals` with `viewport` while the Electron host is available.                                            |
| R007       | Contrast samples. The bundled Electron host does not collect them in v0.1, so R007 reports a pass unless a host supplies samples. |
| R008       | The component tree; not applicable without the runtime.                                                                           |
| R009       | A completed `veya_visual` comparison. Without one, the rule passes with “no visual comparison was captured”.                      |

A pass for R005 without a viewport means "no layout probe was captured", not "the layout is correct". Pass `viewport` when you care about responsive layout.

## Run the rules

Through MCP:

```json
{
  "tool": "veya_signals",
  "arguments": {
    "viewport": { "width": 390, "height": 844 }
  }
}
```

Through the hub:

```bash
curl -s -X POST http://127.0.0.1:7317/v1/sessions/<sessionId>/signals \
  -H 'content-type: application/json' \
  -d '{"viewport":{"width":390,"height":844}}'
```

The host resizes the window that owns the session (the agent window by default), waits two animation frames, probes `scrollWidth` and accessible names, captures a screenshot if the page overflows, and evaluates the rules. Pass a human `sessionId` to probe the human window. Without a viewport, the last probe for the session is reused if one exists.

`veya_context` reports the current failing signals without probing. It reuses the same last probe, if any; see [The context brief](/guide/context). Use `veya_signals` with a viewport when you need a fresh layout and accessibility check.

## The demo's planted defects

`pnpm dev:demo` serves a dashboard with deliberate problems. A useful first evaluation is:

```json
{
  "tool": "veya_signals",
  "arguments": { "viewport": { "width": 390, "height": 844 } }
}
```

Expected failures on a fresh session include:

| Defect                                                            | Signal                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------ |
| `/api/revenue` returns 500 and the component stays in `loading`.  | R002 console error, R003 failed request, R004 stuck loading. |
| The dashboard overflows at 390px.                                 | R005 horizontal overflow, with a screenshot artefact.        |
| The project list has an icon-only button with no accessible name. | R006 unlabelled control.                                     |
| The revenue failure is logged with `console.error`.               | R002 console error.                                          |

The slow `/api/stats` request is recorded in diagnostics as a slow request, but it is not a signal in v0.1. The empty project list without guidance is a product gap, not a deterministic rule failure.

The visual comparison is a separate step. The demo serves a reference variant at `/?reference=1` with the design value of `--color-muted` (`#6b7280`); the live page uses `#9ca3af`.

```json
{
  "tool": "veya_visual",
  "arguments": {
    "reference": "http://127.0.0.1:5173/?reference=1",
    "targets": [{ "target": "[data-veya-id=\"dashboard.revenue\"] .muted" }]
  }
}
```

The report names the token and computed `color` differences, the `RevenueChart.tsx` source and two screenshots. A later `veya_signals` or `veya_context` includes the failing `R009`.

## Read a finding

A failure points at the evidence:

```json
{
  "rule": "R004",
  "severity": "high",
  "status": "fail",
  "summary": "RevenueChart stayed in a loading state after a request failed",
  "fixHint": "Give the request an error branch so the component leaves its loading state.",
  "evidence": {
    "componentId": "dashboard.revenue",
    "source": { "file": "src/App.tsx", "line": 38, "column": 5 },
    "requestId": "req_01JABCDEF"
  }
}
```

Use `veya_trace` with the trace from the related event, or `veya_events` filtered by component or request, to read the cause. Then make the change and evaluate again.

## Fix and verify

1. Inspect the evidence and the source location.
2. Change the component or request handling.
3. Reload the product. This creates a new session.
4. Evaluate the rules again.
5. Use `veya_perform` to verify the corrected behaviour, not just a successful click.

```json
{
  "tool": "veya_perform",
  "arguments": {
    "steps": [
      { "kind": "click", "target": "project.create" },
      {
        "kind": "expect",
        "expect": {
          "events": ["interaction.started", "state.changed"],
          "state": { "dashboard.dialogOpen": true }
        }
      }
    ]
  }
}
```

## Limits

- Rules are deterministic. They do not judge aesthetics or UX quality.
- R005 and R006 need the Electron host for a fresh probe.
- R007 has no contrast samples from the bundled host in v0.1.
- R009 reports the last completed visual comparison. Re-run `veya_visual` after a change; an error report does not replace the last completed report.
- The visual comparison is numeric: tokens, computed CSS, geometry and optional text. It is not a pixel diff and does not import a design file.
- A pass means the rule found nothing in the evidence it had. It does not prove the absence of a defect.

## Next

- [MCP tools](/guide/mcp)
- [The console](/guide/console)
- [Runtime protocol](/protocol)
