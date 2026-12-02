---
title: The console
description: Read the live session, timeline, components, agent context and signals.
---

# The console

The Veya app opens two windows:

- **Product** — the page under development. This is the subject.
- **Console** — a read-only view of what the hub has observed about that page.

The console is for a human watching the loop. It is not a control surface: actions belong to the agent through MCP or to the HTTP command API.

## Panels

| Panel         | Shows                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session       | Route, runtime and CDP channel status, viewport and event count for the active session.                                                            |
| Timeline      | The last 12 events, newest first, with event type and trace id.                                                                                    |
| Components    | The root components reported by the runtime, with `name` or `type` and `source:line`. `no source` means the build did not annotate that component. |
| Agent context | A compact JSON view of route, channel status, component count, business state and diagnostics.                                                     |
| Signals       | Failing signals only, with severity, rule, summary and fix hint.                                                                                   |

The console polls the hub once per second. It picks the newest session that has not been replaced. It is normal for the console to lag the product by up to a second. Polling the brief does not consume or invalidate an agent's context cursor.

## Reading a session

1. **Session** tells you whether the white-box channel is on and how many events exist. In v0.1 a page without the runtime does not create a session, so the console has nothing to show for it.
2. **Timeline** tells you what happened. Click a control in the product and watch `interaction.started` arrive, followed by requests or `state.changed` in the same trace.
3. **Components** tells you what the page says it is. The source location is the file and line the build annotated. If it says `no source`, start with [R008](/guide/signals) rather than guessing.
4. **Agent context** is the same document `veya_context` returns, not a separate summary. It is the best place to confirm what the agent will read, how many bytes it used and what was left out.
5. **Signals** comes from that brief. A panel that says no deterministic finding is a pass, not a guarantee that the product is good. Call `veya_signals` with a viewport for a fresh probe.

## Sessions and reloads

Every page load creates a session. When a newer session arrives for the same URL, the hub marks the old one with `replacedBy` and emits `session.replaced` into the new session. The console follows the newest non-replaced session.

A reload therefore starts a new timeline. If you need the old evidence, query it by session id before the reload or keep the JSONL store under `.veya/`.

## CDP and DevTools

The product window is also driven through Chrome DevTools Protocol: screenshots, input dispatch, geometry, accessibility names and viewport probes. Opening DevTools on the product window can take the debugger session away from the app.

When that happens, page evidence from the runtime keeps flowing, but CDP-backed operations may fail. The client reattaches on the next command; if a screenshot or viewport probe fails, close DevTools and retry. v0.1 does not surface a separate `cdp.detached` event in the console, so treat a CDP failure as an operational hint rather than a timeline entry.

## Where to act instead

- Use [MCP tools](/guide/mcp) to inspect, trace, evaluate, screenshot, perform and navigate.
- Use the HTTP command endpoint when a client cannot speak MCP:

```bash
curl -s http://127.0.0.1:7317/v1/sessions/<sessionId>/commands \
  -H 'content-type: application/json' \
  -d '{"command":{"kind":"click","target":"project.create"}}'
```

The console shows the result of those actions on its next poll.

## Next

- [Signals](/guide/signals)
- [MCP for agents](/guide/mcp)
- [Troubleshooting](/guide/troubleshooting)
