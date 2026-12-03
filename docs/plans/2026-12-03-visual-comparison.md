# M2.1 — Visual comparison against a reference page

> Approved 2026-12-03. Internal plan; not part of the public documentation site.
> Reference source chosen by the user: a reference page URL, not a baseline, token-only audit or design image.

**Goal:** an agent can load a reference build at the same viewport as the live session and receive deterministic, source-linked differences for design tokens, computed CSS, geometry and optional text, plus live/reference screenshots. The comparison is not a pixel score. The hidden reference window never registers a session, and a completed comparison with differences also fails `R009` in the context brief.

## Current state

- M1 is done: context brief, agent window, ordered `perform` steps. `veya_visual` and `R009` did not exist.
- `@veya/cdp` could evaluate expressions, box, click, screenshot, emulate a viewport, read the AX tree and compute contrast, but had no computed-style/token probe.
- The desktop app owned a human and an agent product window, a console, two CDP clients and a `hostFor` router; there was no reference window.
- `@veya/signals` had R001–R008. The console had no reference panel.
- The demo had no design tokens or visual defect. The acceptance suite had six tests and drove only the hub HTTP API.

## Design

### Contract

MCP tool `veya_visual` and hub route `POST /v1/sessions/:id/visual`:

```ts
type VisualRequest = {
  reference: string;
  targets: Array<{
    target: string;
    properties?: string[];
    compareText?: boolean;
  }>;
  viewport?: { width: number; height: number };
  waitFor?: string;
  timeoutMs?: number;
  tolerancePx?: number;
};
```

`targets` holds 1–12 entries; `properties` 1–32; `viewport` defaults to 1440×900; `timeoutMs` is the total load and settle budget (default 10s, max 30s); `tolerancePx` defaults to 1 (max 8). The live window is resized to the viewport, like `veya_signals`; the reference window is set to the same size. The live page is not reloaded; the reference page is loaded fresh per call.

Report (`VisualReport`):

```ts
{
  ok: boolean;
  reference: string;
  viewport: { width: number; height: number };
  capturedAt: number;
  targets: Array<{
    target: string;
    status: "match" | "difference" | "missing_live" | "missing_reference" | "missing_both";
    componentId?: string;
    source: SourceRef | null;
    differences: Array<{
      kind: "style" | "geometry" | "text" | "missing_target";
      property: string;
      expected: JsonValue;
      actual: JsonValue;
    }>;
  }>;
  tokens: {
    changed: Array<{ name: string; expected: string; actual: string }>;
    missing: string[];
    extra: string[];
    truncated: boolean;
  };
  mismatches: number;
  artifacts?: { live: string; reference: string };
  error?: { code: string; message: string };
}
```

`ok = !error && mismatches === 0`; `mismatches` counts target differences plus changed and missing tokens; extra tokens are informational. Error codes: `host_unavailable`, `reference_unavailable`, `reference_timeout`, `live_unavailable`, `probe_failed`, `capture_failed`, `viewport_mismatch`, `visual_failed`. `GET /v1/sessions/:id` gains `visual` (the last completed report).

### Reference window

- One hidden `BrowserWindow` (`show: false`, `backgroundThrottling: false`, in-memory partition `veya-reference`, preload with `--veya-window=reference`).
- The preload exposes `veyaWindow.kind` as `human | agent | reference`; `runtime.start()` returns before opening the transport or installing sensors when the kind is `reference`. The page renders and can be compared but never creates a session.
- One comparison at a time through a shared gate; the human and agent hosts share the reference window.
- The reference window is destroyed when the last visible window closes, so the desktop lifecycle is unchanged.
- The hidden window has `document.visibilityState === "hidden"`; a reference build that branches on visibility is unsupported.
- A reference build on an older instrumented runtime may still register a session; use this checkout or an uninstrumented reference.

### Probe and comparison

`@veya/cdp` adds `visualProbeExpression`, `parseVisualPage` and `VISUAL_DEFAULT_PROPERTIES`. The expression collects CSS custom properties from the page stylesheets (computed on the document root, capped at 200 with `tokensTruncated`), and per target: found flag, bounds after scrolling to the top, the requested computed styles, optional normalised text, the closest `data-veya-id` and `data-veya-loc`.

Targets resolve as a semantic `data-veya-id` first, then a raw CSS selector. The comparison is numeric: tokens by name; styles by exact computed string; bounds by x/y/width/height within `tolerancePx`; text only when requested. A missing target is a mismatch. The live and reference actual viewports must match, or the report returns `viewport_mismatch`.

The source is the live target's own `data-veya-loc`, then the snapshot component's source, else `null`. The reference side has no source.

### Signals and console

`R009` (“Reference design mismatch”, medium) is added to the protocol. `SignalInput` gains `visual?: VisualReport`; `rules/visual.ts` returns a pass without a completed comparison or on a match, one fail per target with differences (summary listing up to three property values, evidence component/source/selector/live artefact), and one fail for changed/missing tokens (reference artefact). `detectedAt` is the report's time.

The hub stores the last completed report on the session (error reports do not replace it), passes it to `evaluateSignals` for both `veya_signals` and `veya_context`, and returns it in the session detail. The console adds a read-only Visual panel with the reference URL, status, target differences, token changes and artefact links.

### Demo

`apps/demo/src/styles.css` gains `:root` design tokens, the planted `--color-muted: #9ca3af` and `html[data-reference] { --color-muted: #6b7280; }`. `.muted` uses the token; `?reference=1` sets `data-reference` in `main.tsx`. The acceptance target `[data-veya-id="dashboard.revenue"] .muted` then differs in both the token and the computed `color`, with the other targets matching.

## Tasks

1. **Protocol** — `visual.ts` (limits, target/request/page schemas and types), `visual-report.ts`, exports, `R009`; tests; index export allowance 17.
2. **CDP** — `visual.ts` (default properties, expression, parser), export, tests.
3. **Signals** — `SignalInput.visual`, `rules/visual.ts`, wiring, tests; count 9.
4. **Hub** — `HubHost.visual`/`VisualProbeResult`, `SessionRecord.visual`, `HubServices.visual`, `visual/compare.ts` + test, `visual/service.ts`, route, detail, signal pass-through, hub tests; `events/query.ts` extracted to keep `hub.ts` under 500 lines.
5. **MCP** — `VisualInput`, operation, `veya_visual` tool, 11-tool test, no-host test; `ops.ts` allowance 12.
6. **Runtime/preload** — `reference` window kind, inert start; runtime test.
7. **Desktop host** — `frames.ts`, `visual.ts` (gate, load/settle/probe/capture), reference window/CDP/lifecycle in `main.ts`, `visual` in `host.ts`.
8. **Console** — detail parsing, `visual-panel.tsx`, `panel.tsx` extraction, `App.tsx`.
9. **Demo** — tokens, defect, reference mode.
10. **E2E** — failing comparison (token + colour, source, artefacts, R009 in signals/context, detail, no reference session) and the matching comparison.
11. **Docs** — protocol/guide/console/signals/mcp/getting-started/what-is/troubleshooting/instrument/index/roadmap/decisions in English and Chinese; README, AGENTS, PRODUCT; this plan.
12. **Verify** — `pnpm check`, `pnpm test:e2e`; manual `pnpm dev:demo` + `pnpm dev` + `veya_visual` and the console panel.

## Review focus

| Failure mode                              | Where it is handled                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------------------- |
| Reference URL unreachable or slow         | `reference_unavailable` / `reference_timeout` reports; no hang                     |
| Hidden reference window creates a session | preload `reference` kind + inert `runtime.start`; e2e asserts only human and agent |
| Reference window keeps the app alive      | destroyed when the last visible window closes                                      |
| Live and reference viewports differ       | `viewport_mismatch` with both actual viewports                                     |
| Dynamic data / text noise                 | scoped targets and properties; `compareText` opt-in; geometry tolerance            |
| Token flood                               | cap 200, `truncated`, extra tokens not counted                                     |
| Concurrent comparisons                    | one reference window, shared gate                                                  |
| Stale R009                                | report time; last completed comparison; re-run after changes                       |
| Live window resized by the tool           | documented, same as `veya_signals`                                                 |
| `hub.ts` over 500 lines                   | visual service and event query extracted                                           |
| Landmines export counts                   | protocol index 17, MCP ops 12; new modules ≤6 exports                              |
| Protocol docs coupling                    | R009 in both protocol pages; no event type                                         |
| No test doubles                           | comparison tested as a pure function; host path in the real Electron e2e           |

## Verification

```bash
pnpm check
pnpm test:e2e
```

Manual: `pnpm dev:demo` and `pnpm dev`, then `POST /v1/sessions/<agent-id>/visual` with `http://127.0.0.1:5173/?reference=1` and the `.muted` target. Expected: a `--color-muted` token change, a `color` style difference with a `RevenueChart.tsx` source, two artefacts, no reference session, a failing R009, and the console's Visual panel. The same call without `?reference=1` returns `ok: true`.

## Out of scope

- Pixel-level image diff, design-image import and image alignment.
- Named stored baselines / visual regression history.
- More than one reference window; authenticated or private reference pages.
- More than one reference page per call; the scenario DSL and UX review (M2.2/M2.3).
- Serialising every command per session; concurrent `perform` and `veya_visual` calls race on the window and must be avoided by the caller.
- A new event type or protocol version bump.
- A console control to start a comparison.

## Assumptions

- The reference is an http(s) page reachable from the app; a reference build on this checkout's runtime is inert, an older instrumented build may create a session.
- The reference and live pages share the target selectors/ids; the caller chooses targets that behave the same in both.
- The live page is a Veya session; the tool needs a session and its window.
- The comparison is numeric and source-linked; screenshots are evidence, not the comparison.
- The live window is resized to the viewport and left there, like `veya_signals`.
- The hidden reference window has `document.visibilityState === "hidden"`; a visibility-dependent reference build is out of scope.
