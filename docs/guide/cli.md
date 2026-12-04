---
title: The CLI
description: Drive a running Veya from the terminal and discover the hub through runtime.json.
---

# The CLI

`veya` is a thin client over the hub's HTTP API. It discovers the running app, reads one session and prints a result; it owns no transport and no session state. An agent can use it in a terminal, or use the same hub through MCP.

The app writes `~/.veya/runtime.json` when it starts and removes it when it exits:

```json
{
  "version": "0.1.0",
  "protocol": "0.1",
  "hubUrl": "http://127.0.0.1:7317",
  "mcpUrl": "http://127.0.0.1:7317/mcp",
  "pid": 12345,
  "startedAt": 1796312480403
}
```

The CLI resolves the hub in this order: `--hub`, `VEYA_HUB_URL`, the runtime file, then `http://127.0.0.1:7317`. Override the file with `--runtime-file` or `VEYA_RUNTIME_FILE`.

## Run it

After installing the macOS app, `veya` is on your `PATH` (see [Install the app](/guide/install)). In this checkout, run the source entrypoint:

```bash
veya status
veya context --json

# or, without the installed command
pnpm exec vpx packages/cli/src/bin.ts status
```

## Commands

| Command                        | What it does                                                        |
| ------------------------------ | ------------------------------------------------------------------- |
| `status`                       | Hub, MCP URL, version and session counts.                           |
| `pages`                        | Mode, evidence, route and id for every live session.                |
| `open <url>`                   | Navigate the agent window (or `--mode human`).                      |
| `context`                      | The budgeted brief; `--since` and `--max-bytes` are forwarded.      |
| `inspect`                      | The snapshot, or a component/outline count.                         |
| `survey`                       | Landmarks, controls, links, headings and forms for the page.        |
| `signals`                      | Evaluate R001–R009; `--viewport 390x844` probes layout and a11y.    |
| `events`                       | Recent events; filter with `--type`, `--trace` and `--limit`.       |
| `screenshot`                   | Print the artifact URL, or write a PNG with `--out`.                |
| `perform --steps <file\|json>` | Run a verified click/expect flow; exit 1 when an expectation fails. |
| `scenario --file <path>`       | Run a verified scenario document; exit 1 when a step fails.         |
| `capabilities`                 | What this build can do, including signal requirements and limits.   |
| `mcp`                          | Print the MCP client configuration for the running app.             |
| `doctor`                       | Check the discovery file, health, version and sessions.             |

Every command accepts `--json` for stable machine output and `--session <id>` to choose a session. Without a session, read commands use the newest agent session and fall back to the newest session.

## Examples

```bash
# A plain page with no SDK still produces a black-box brief and a survey.
pnpm exec vpx packages/cli/src/bin.ts context
pnpm exec vpx packages/cli/src/bin.ts survey --json

# Click an outline selector and verify the request it caused.
pnpm exec vpx packages/cli/src/bin.ts perform --steps \
  '[{"kind":"click","target":"#load"},{"kind":"expect","expect":{"events":["network.request.completed"]}}]'
```

`perform` exits 1 on `ok: false` and prints the failing step, so a script can branch on it. A click that lands is not a behaviour that worked.

A scenario file is the repeatable form of the same idea:

```bash
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json
pnpm exec vpx packages/cli/src/bin.ts scenario --file flows/create-project.json --json
```

The document is validated before the request: a malformed file exits 3 without touching the page. A valid document that does not verify exits 1 and prints the scenario step index, its kind and the missing checks. See [Scenarios](/guide/scenarios) for the document format.

## Exit codes

| Code | Meaning                                                         |
| ---- | --------------------------------------------------------------- |
| `0`  | The command completed.                                          |
| `1`  | The tool ran but the result failed, or the flow did not verify. |
| `2`  | The app is not reachable, or no session is open.                |
| `3`  | Usage error: unknown command, missing argument, bad viewport.   |

## Discovery failures

If `status` says the app is not running, open the Veya app and wait for `veya:ready`. Check that `~/.veya/runtime.json` points at the port you expect, or pass `--hub` directly:

```bash
pnpm exec vpx packages/cli/src/bin.ts --hub http://127.0.0.1:7417 status
```

`doctor` prints which source won and whether the runtime file exists. A stale file is harmless: the CLI still tries the hub and reports the connection error rather than trusting the file.
