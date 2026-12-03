---
title: Install the app
description: Download the macOS build, run the first launch, and use the installed veya command.
---

# Install the app

The first public build is a macOS app for Apple Silicon, ad-hoc signed and not notarized. Every GitHub Release carries a zip, a dmg and `SHA256SUMS.txt`.

## Download

Open the repository's Releases page and download `Veya-<version>-macos-arm64.zip` (or the dmg) and `SHA256SUMS.txt`. The build requires macOS 13 or later on Apple Silicon; Intel Macs are not supported by this release.

Verify the download:

```bash
shasum -a 256 -c SHA256SUMS.txt
```

Unzip the archive, or open the dmg and drag `Veya.app` into `/Applications`.

The app is not notarized. On first launch macOS may refuse it:

- Right-click `Veya.app`, choose **Open**, then confirm; or
- `xattr -dr com.apple.quarantine /Applications/Veya.app`

After that the app launches normally. There is no auto-update; install a newer release by replacing the app.

## First launch

Veya starts the hub and the MCP endpoint at `http://127.0.0.1:7317/mcp`, opens the human, agent and console windows, and writes `~/.veya/runtime.json` so a terminal can find it.

It also installs the `veya` command once. The installer prefers a directory that is already on your login `PATH` and writable — `/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin`, then `~/.veya/bin`. If the chosen directory is not on `PATH`, it appends a marked block to `~/.zshrc`:

```sh
# >>> veya cli >>>
export PATH="$HOME/.local/bin:$PATH"
# <<< veya cli <<<
```

Open a new terminal and check:

```bash
veya status
```

The console header shows the installed CLI path. Set `VEYA_SKIP_CLI_INSTALL=1` to skip the install, or `VEYA_CLI_DIR` to choose the directory.

## Open a page

In the console, type a URL into the **Target** field and press **Open**. The human and agent windows load it. Any page works; a Vite + React app with the Veya plugin upgrades the same session to the white-box channel.

From a terminal:

```bash
veya open https://example.com
veya context --json
veya survey
```

## Connect an agent

Print the MCP configuration:

```bash
veya mcp
```

It prints:

```json
{
  "mcpServers": {
    "veya": {
      "url": "http://127.0.0.1:7317/mcp"
    }
  }
}
```

Point Claude Code, Cursor, Codex or another Streamable HTTP client at that URL. The endpoint is local-only and has no authentication; do not expose the port.

## Verify

```bash
veya status          # hub, MCP, version and sessions
veya pages           # human and agent sessions
veya survey --json   # landmarks, controls, links on the current page
veya context         # the budgeted brief
```

If `veya` is not found, open a new terminal after the first launch, or check the path in the console header. `veya doctor` prints the discovery source and health.

## Where data lives

- `~/.veya/runtime.json` — discovery for the CLI, removed when the app exits.
- `~/Library/Application Support/Veya/data` — sessions, evidence and screenshots.
- `~/.veya/` — the runtime file and, if used, the CLI shim.
- `~/Library/Application Support/Veya/` — Electron profiles for the product windows.

## Uninstall

Quit the app, delete `Veya.app`, then remove the CLI shim (`veya` in the directory shown by the console), the `~/.veya` directory, and the marked `# >>> veya cli >>>` block from `~/.zshrc`. The app data under `~/Library/Application Support/Veya` can be deleted too.

## Publishing a release

`apps/desktop/package.json` holds the version and the tag must match it. Set `"version"` to `x.y.z` (no prerelease suffix), commit, then tag and push:

```bash
git tag v0.1.0
git push origin v0.1.0
```

The Release workflow runs `pnpm check` on Ubuntu, then on macOS runs `pnpm test:e2e`, builds the app, packages it, and extracts and boots the result before uploading `Veya-<version>-macos-arm64.zip`, its dmg and `SHA256SUMS.txt` and creating a draft GitHub Release. Review the draft and publish it.

A tag that does not equal `v<version>`, a prerelease suffix, a failed signature or a failed packaged-app check stops the run before a release exists. A manual `workflow_dispatch` run uploads the artifacts without creating a release.

Run the same steps locally:

```bash
pnpm --filter @veya/desktop build
pnpm exec vpx apps/desktop/build/package-macos.ts
pnpm exec vpx apps/desktop/build/verify-macos.ts
```

A restricted shell cannot mount a disk image, so local packaging may skip the dmg with a warning and keep the zip; CI requires the dmg.

## Limits

- macOS only for this release; Windows and Linux follow.
- Apple Silicon (arm64) only; Intel Macs are not supported.
- Ad-hoc signing, no notarization. Gatekeeper needs the one-time step above.
- No auto-update and no published npm packages.
- The SDK is optional: without it every page is a black-box session with an outline, network, console, screenshots and CDP actions.
