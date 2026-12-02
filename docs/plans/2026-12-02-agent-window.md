# M1.3 — Agent window with its own profile

> Approved 2026-12-02. Internal plan; not part of the public documentation site.

**Goal:** an agent can navigate and act in its own product window, with its own profile,
without hijacking the human window. MCP tools default to the agent session; the human
window remains a normal session that a caller can target explicitly.

## Current state

- The desktop app creates one human product window, attaches one CDP client, and passes one
  `HubHost` to the hub.
- `session.mode` exists in the protocol (`human | agent | managed`), but the runtime always
  writes `human`.
- The hub replaces a session by URL alone, so two windows on the same URL would replace
  each other.
- MCP defaults to the newest non-replaced session; with two windows that is nondeterministic.
- The runtime session id is `ses_1` in every page realm; two windows collide on the hub key.

## Design

### Two windows, two profiles

- Human product window: default Electron partition.
- Agent product window: `persist:veya-agent`, so cookies and storage are separate and
  persistent.
- `VEYA_AGENT_TARGET` selects the agent URL; it defaults to `VEYA_TARGET`.
- Both windows load the same instrumented app by default and retry until it is listening.

### Window kind → session mode

- The preload reads `--veya-window=agent` from `additionalArguments` and exposes
  `window.veyaWindow.kind`.
- The runtime reads that bridge (or `RuntimeOptions.mode`) and writes `session.mode` in the
  hello. Outside Electron it defaults to `human`.
- The runtime session id is random (`crypto.randomUUID` with a time/random fallback), so two
  page realms never share `ses_1`.

### Routing

- `HubOptions.hostFor(session)` resolves the `HubHost` for a session. The desktop maps
  `human` to the human host and everything else to the agent host. `host` remains the
  fallback for standalone hubs.
- Session replacement is scoped by `url` and `mode`: a reload replaces the same window's
  previous session; human and agent sessions on the same URL coexist.
- Commands, screenshots and viewport probes use the window that owns the session.

### Defaults

- MCP: without `sessionId`, use the newest agent session; if none, the newest session.
  `veya_navigate` therefore moves the agent window, not the human one.
- Console: default to the newest human session, with a session picker to follow the agent.
- The console is polled by session id; it does not affect context cursors.

## Tasks

1. Runtime/preload: window bridge, `mode` option, random session ids.
2. Electron: two windows, partitions, two CDP clients, `hostFor`, both-session readiness.
3. Hub: `hostFor`, mode-scoped `forUrl`, tests.
4. MCP: agent-first default, tool descriptions, tests.
5. Console: mode in the session summary, session picker, human default.
6. E2E: assert both sessions, resize/act on the agent session, human viewport unchanged.
7. Docs: console/getting-started/MCP/what-is/signals/context/troubleshooting/protocol,
   roadmap, decisions, README, AGENTS, PRODUCT, this plan.
8. Verify: `pnpm check`, `pnpm test:e2e`.

## Verification

```bash
pnpm check
pnpm test:e2e
```

`pnpm test:e2e` runs six acceptance tests against a real Electron app and both windows.

## Out of scope

- More than one agent window.
- Per-window MCP endpoints.
- Mobile or non-Electron runtimes.
- Declarative multi-step `perform`.
- A packaged/signed desktop app.
