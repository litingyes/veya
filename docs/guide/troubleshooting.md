---
title: Troubleshooting
description: Fix the common failures around ports, sessions, instrumentation, CDP and MCP.
---

# Troubleshooting

The first rule is the important one: **the app must be running**. The hub, MCP endpoint and evidence store live in the Electron process. A CLI or MCP client cannot inspect a product without it.

## The app is not running

Symptoms:

- An MCP client cannot connect to `127.0.0.1:7317`.
- The console is empty.
- A command answers that no session is connected.

Fix:

```bash
pnpm dev
```

Wait for `veya:ready`. If the process exits, read the `veya:error` line. The app prints that line instead of hanging.

## Ports are taken

| Port   | Owner                                        |
| ------ | -------------------------------------------- |
| `5173` | The app under development (`pnpm dev:demo`). |
| `5174` | The console dev server.                      |
| `7317` | Hub and MCP endpoint.                        |
| `5175` | This documentation site (`pnpm docs:dev`).   |

If `7317` is taken, set another port for both the app and the MCP client:

```bash
VEYA_HUB_PORT=7417 pnpm dev
```

The MCP URL becomes `http://127.0.0.1:7417/mcp`. The console's built-in hub URL is fixed at `7317`, so the console panels will not follow a custom port in v0.1. The MCP endpoint does.

If `5173` is taken, the demo fails because it uses `strictPort`. Stop the other process or change the demo port and `VEYA_TARGET` together.

## Electron installation

`pnpm install` downloads the Electron binary. If the download is blocked, use a mirror and reinstall:

```bash
ELECTRON_MIRROR=https://registry.npmmirror.com/-/binary/electron/ pnpm install
```

If the binary is still missing, remove the Electron package from `node_modules` and reinstall. A failed Electron download is an installation failure, not an app error.

## No product session

Symptoms:

- `veya_sessions` returns an empty list.
- The console says "No product session yet".

Check:

1. The human and agent product windows are open and loaded. The defaults are `VEYA_TARGET` and `VEYA_AGENT_TARGET` (`http://127.0.0.1:5173` unless changed).
2. `pnpm dev:demo` is running if you are using the demo.
3. The page is instrumented with `@veya/vite-plugin`, and the plugin is active in serve mode.
4. The page is Vite + React with `@veya/vite-plugin` active if you expect components, state and source. A page without the runtime still creates a black-box session.
5. The runtime can reach `ws://127.0.0.1:7317/v1/runtime`. A custom hub port requires updating `hubUrl`.

`pnpm dev` retries both product URLs every second, so it is fine to start it before the demo. `veya_sessions` should show one `mode: human` and one `mode: agent` session.

## The agent window is missing

If `veya_sessions` has no `mode: agent` session, or the agent window stays blank:

- `VEYA_AGENT_TARGET` must point at an instrumented page; it defaults to `VEYA_TARGET`.
- The agent window uses the `persist:veya-agent` partition under `.cache/electron-user-data/Partitions`. Clear that directory if a stale profile is stuck.
- The Veya preload must expose the window kind. A custom Electron shell without `apps/desktop/electron/preload.ts` reports every window as `human`, so the two sessions replace each other.
- Both windows get a session; a page without the plugin is black-box in both, with no components or state.

Without a `sessionId`, MCP tools target the newest agent session. If a tool acts on the wrong page, pass the session id from `veya_sessions`.

## No snapshot

If `veya_inspect` or `veya_context` returns `null`, the session exists but the hub has not received a snapshot yet.

Common causes:

- The page has just loaded; retry after the runtime hello and the first snapshot.
- The runtime sent a malformed snapshot; check the browser console and the hub logs.
- The runtime is not running. Without the plugin the session is black-box: it has an outline but no components or state.

## The context brief is a baseline or truncated

- `baseline: true` with `baselineReason: "cursor_unavailable"` means the cursor is older than the 32-snapshot history, came from another session, or the hub restarted. It is not an error; continue with the new `cursor`.
- `budget.truncated: true` and non-zero `omitted` mean the brief fit its budget and left material out. Raise `maxBytes` (up to 65536) or follow `next`: `veya_inspect`, `veya_events`, `veya_state` or `veya_signals`.
- The brief reports current failing signals without probing. Call `veya_signals` with a `viewport` when you need a fresh layout and accessibility check.
- Reading the brief does not create a history point, so console polling does not invalidate an agent's cursor.

## Components have no source

`source: null` is a fact, not a missing field to invent. It means the build did not annotate that component.

Check:

- The component is rendered through JSX that the plugin transformed.
- The component is inside an `AgentComponent`; a `data-veya-id` alone does not create a node.
- The file is inside the Vite project root and is transformed during dev.
- The component is not created by a library that bypasses the plugin.

Signal R008 reports every component without a source location.

## MCP cannot connect

- Confirm the app is running and the `veya:ready` line printed.
- Confirm the URL is `http://127.0.0.1:7317/mcp`, or the custom `VEYA_HUB_PORT`.
- Use the client's Streamable HTTP transport. Some clients need `"type": "http"` explicitly.
- Do not use `localhost` if the client resolves it to IPv6 and the server is IPv4-only. `127.0.0.1` is the safe form.
- The endpoint has no authentication. It is not a remote service.

## `veya_perform` returns `ok: false`

Read `error.code`, `error.stepIndex` and `error.missing`:

- `expectation_timeout` — the step at `stepIndex` did not see the expected events or state within `timeoutMs`. Check that step against the product flow; later steps did not run. The full trace is still available through `veya_trace`.
- `action_unavailable` — the click target at `stepIndex` was not found or could not be clicked. Check the semantic id or selector.
- `steps_required` — the perform command arrived without a steps list.
- `target_required` — a click command was sent without a target.
- `host_unavailable` — the operation needs a window to own the session and this hub has none.

A successful click is not a successful behaviour. If the expected state is wrong, fix that step before assuming the product is broken.

## A scenario does not verify

The report carries `ok`, the executed steps and the first `error`. Read `error.code`, `error.stepIndex` and `missing`:

- `expectation_timeout` — the step at `stepIndex` did not see its events or state within `timeoutMs`. `stepIndex` is the scenario index, not the compiled `perform` index; later steps did not run.
- `action_unavailable` — the click target was not found or could not be clicked. Check the `data-veya-id` or selector.
- `unsupported_without_runtime` — a state expectation on a black-box page. Use an `events` expectation, or run the scenario against an instrumented build.
- `navigate_timeout` — the page loaded but never reported navigation. Check that the URL is served and retry; the recorder reports the load.
- `host_unavailable` — `navigate`, `resize` or `screenshot` needs a window; a standalone hub has none.
- `command_failed` — the command threw, for example a screenshot capture with DevTools open.

A document that fails validation is a 400 from the hub and exit 3 from the CLI; it never runs. A valid document that does not verify exits 1 and prints the failing step.

## Signals are all passing

A pass can mean the rule had no evidence to inspect.

- R005 and R006 need `veya_signals` with a `viewport` while the Electron host is available.
- R007 has no contrast samples from the bundled host in v0.1, so it passes by default.
- R009 needs a completed `veya_visual`; without one it passes with a “no visual comparison” message.
- R003 and R004 need a failed request. A fresh page that has not loaded data yet has nothing to report.
- R008 only fires for components the app actually reported; without the runtime it reports not applicable.

Run the rules with a viewport and interact with the product first.

## Screenshots and probes fail

Screenshots, input dispatch, geometry and viewport probes use Chrome DevTools Protocol over `webContents.debugger`. Opening DevTools on a product window can take that window's debugger session away from the app. Screenshots and probes use the window that owns the session.

Close DevTools and retry. The client reattaches on the next command. v0.1 does not emit a `cdp.detached` timeline event, so a failed probe is the signal to retry rather than an entry to search for.

A standalone hub has no product windows and cannot capture screenshots or run viewport probes.

## Visual comparison fails

`veya_visual` returns an `error.code` on the report:

- `host_unavailable` — the hub has no reference window to compare. The bundled desktop app provides one; a standalone hub does not.
- `reference_unavailable` or `reference_timeout` — the reference URL could not load or settle within `timeoutMs`. Confirm the reference build is served and reachable from the app.
- `viewport_mismatch` — the live and reference pages ended up at different inner sizes, usually a scrollbar difference. Pick a viewport where both fit.
- A target with `missing_live`, `missing_reference` or `missing_both` — the selector or `data-veya-id` is not in that page. Use a target shared by both pages.
- `live_unavailable`, `probe_failed` or `capture_failed` — the CDP side of one window failed; retry with DevTools closed.

The tool resizes the live window to the viewport and leaves it there. The reference window is hidden and never becomes a session. An error report does not replace the last completed comparison; `R009` keeps reporting the last one. Pixel-level image diff and design-file import are not part of v0.1.

## The console shows an old session

The desktop host keeps one session per window across reloads and navigation. A standalone runtime session is replaced when a newer session arrives for the same URL and mode; the hub marks the old one `replacedBy`. Human and agent sessions coexist; the console follows the selected session, defaulting to the human one.

If you need the old evidence, query it by session id before reloading. The JSONL store under `.veya/` keeps what was written, but the in-memory registry starts empty when the app restarts.

## No Fast Refresh

Vite+ inlines Vite, so `@vitejs/plugin-react` cannot resolve against it and the Veya plugin stays self-contained. Saving a file reloads the page instead of hot-updating it. The desktop session survives the reload; this is expected.

## Reset local state

The hub writes under `.veya/` by default. To start clean:

1. Stop the app.
2. Remove `.veya/` if you no longer need the evidence.
3. Start the app again.

Sessions are held in memory by the running hub; restarting the app clears them even if the JSONL files remain. The agent window's profile lives under `.cache/electron-user-data/Partitions`; remove that directory separately if you want a clean agent profile.

## Documentation site

- `pnpm docs:dev` serves the docs on `http://127.0.0.1:5175`.
- `pnpm docs:build` writes `docs/.vitepress/dist`.
- `pnpm docs:preview` serves the production build on the preview port.
- Missing Chinese pages fail `pnpm check` through the i18n parity test.

## The installed app

- **macOS refuses to open the app.** It is ad-hoc signed, not notarized. Right-click the app and choose **Open**, or run `xattr -dr com.apple.quarantine /Applications/Veya.app`.
- **`veya` is not found.** Open a new terminal after the first launch. The console header shows the installed path; `VEYA_CLI_DIR` chooses the directory and `VEYA_SKIP_CLI_INSTALL=1` skips the install. If the directory was not on `PATH`, the installer appended a `# >>> veya cli >>>` block to `~/.zshrc`.
- **The release has no dmg.** The workflow always produces a zip; the dmg is optional and depends on `hdiutil` on the runner.
- **The console has no page.** Type a URL into the Target field and press Open. A downloaded build starts on `about:blank`.
- **Data is in the wrong place.** A packaged app writes under `~/Library/Application Support/Veya/data`; `VEYA_DATA_DIR` overrides it for tests.

## Known v0.1 gaps

- macOS only: the app is ad-hoc signed, not notarized; there is no Windows/Linux build, auto-update or published npm package.
- The CLI is installed by the app on first launch; there is no standalone CLI package yet. MCP is HTTP.
- No `cdp.detached` event in the timeline.
- No contrast samples for R007 from the bundled host.
- No pixel-level visual diff or design-file import; `veya_visual` compares a reachable reference page numerically.
- No Fast Refresh.
- No LLM visual or UX judge.

See the [roadmap](/roadmap) for what is planned.

## Next

- [Getting started](/guide/getting-started)
- [Instrument your app](/guide/instrument-your-app)
- [Signals](/guide/signals)
