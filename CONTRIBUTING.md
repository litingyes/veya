# Contributing to Veya

Veya is developed on the `release` branch. Tags are releases; there is no long-lived
development branch while the version is 0.x.

## Development

```bash
pnpm install
pnpm check
pnpm test:e2e
pnpm dev
```

`pnpm check` runs formatting, lint, type check, the unit tests, the bilingual docs parity
test and the docs build. Run it before every commit. `pnpm test:e2e` drives the real
Electron app and is required for changes to the app, CLI, MCP, hub or runtime.

The docs are bilingual: English lives in `docs/`, Simplified Chinese in `docs/zh/` at the
same relative path. A user-visible change updates both in the same change.

## Commits

Use Conventional Commits:

- `feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `build`, `chore`.
- A scope names the package or app that owns the change, such as `feat(desktop):` or
  `fix(protocol):`.
- A breaking change carries `!`, such as `feat(protocol)!:`.
- The subject is imperative and short; the body explains why.

## Changelog

The changelog is data, not a second document. `docs/changelog.json` is the only source;
`/changelog` and `/zh/changelog` are thin pages that render it through the same component.
Do not copy entries into the Markdown pages or create a second content file.

Every user-visible change adds an entry to the `unreleased` array in the same commit:

```json
{
  "kind": "fixed",
  "en": "The console no longer loses the selected session after a reload.",
  "zh": "控制台在刷新后不再丢失已选中的 session。"
}
```

- `kind` is one of `added`, `changed`, `deprecated`, `removed`, `fixed`, `security`.
- Both `en` and `zh` are required and non-empty. The page picks the language from the
  current locale, formats the date and translates the category labels automatically.
- Write from the user's side, one sentence per entry. No file names, commit hashes or test
  counts.
- The public page shows released versions only. `unreleased` is the staging area for the
  next release; `prepare-release.ts` moves it into `releases[0]` and empties it.

The `.vite-hooks/commit-msg` hook blocks a commit that stages user-visible source without
staging `docs/changelog.json`:

- `apps/desktop/src/**`
- `apps/desktop/electron/**`
- `packages/*/src/**`

Tests, fixtures, docs, CI, build tooling and the demo app do not need an entry. For a
refactor, a test-only change, a docs change, a CI change or a dependency bump with no
behavior change, put `[skip changelog]` in the commit message. The hook skips merge and
rebase commits, because those replay work that was already checked. `git commit
--no-verify` and `VP_GIT_HOOKS=0` bypass the hook; do not use them for ordinary work.

If the hook is not running, check `vp hooks status` and run `pnpm install` (its `prepare`
script installs the dispatcher).

## Versioning

- `apps/desktop/package.json` is the only app version. Workspace packages stay private at
  `0.0.0`; nothing is published to npm.
- The version is `x.y.z` with no prerelease suffix. `CFBundleShortVersionString` and
  `releaseVersion` reject suffixes.
- While the version is 0.x, a breaking change bumps the minor version (`0.1.0` to
  `0.2.0`); a feature or fix bumps the patch version (`0.2.0` to `0.2.1`). After 1.0,
  standard Semantic Versioning applies.
- The runtime protocol version is independent. `PROTOCOL_VERSION` in
  `packages/protocol/src/version.ts` changes only for a wire-incompatible protocol change,
  and `docs/protocol.md` changes with it.
- A release tag is annotated, named `v<version>`, and never moved after the release is
  published. Fix a published release with a patch version, not by retagging.

## Releasing

The changelog and the version are bumped together by the script; never edit one without
the other.

```bash
git switch release
git pull --ff-only
git status                       # must be clean
pnpm check
pnpm test:e2e                    # or confirm CI is green on the commit
pnpm exec vpx apps/desktop/build/prepare-release.ts 0.2.0
git diff                         # review the JSON entries, version and date
pnpm check
git add docs/changelog.json apps/desktop/package.json
git commit -m "chore(release): 0.2.0"
git tag -a v0.2.0 -m "Veya 0.2.0"
git push origin release v0.2.0
```

The tag starts the Release workflow:

1. `check` runs `pnpm check` and verifies that the tag equals `v<version>`, that
   `docs/changelog.json` has a release for that version, and that the release has entries.
2. `macos` runs the acceptance suite, builds and packages the app, extracts the zip and
   boots it, then runs the packaged CLI before uploading the artifacts.
3. `publish` creates a draft GitHub Release named `Veya <tag>` with the English release
   notes generated from `docs/changelog.json`.

Review the draft: the notes, `Veya-<version>-macos-arm64.zip`, the dmg and
`SHA256SUMS.txt`. Publish it when they are right. Publishing triggers the Docs workflow,
which builds the site from the tag and deploys it; `/changelog` and `/zh/changelog` then
show the new version.

## Verifying a release

```bash
shasum -a 256 -c SHA256SUMS.txt
```

Unzip the archive or open the dmg, move `Veya.app` to Applications, and run:

```bash
veya status
```

It must report `Veya <version>`. The first launch may need the Gatekeeper step in the
install guide.

## When a release fails

- **Tag, version or changelog mismatch**: the `check` job fails before macOS runs. Fix the
  commit, delete the unpublished tag locally and remotely
  (`git tag -d vX.Y.Z`, `git push origin :refs/tags/vX.Y.Z`), and tag again.
- **Acceptance, packaging or verification failure**: no draft is created. Fix the cause and
  retag the fixed commit; do not publish a partial release.
- **A draft is wrong**: delete the draft. If the tag was never published, delete the tag
  and retag the fix. Once a release is published, leave its tag alone and ship a patch.
- **Docs deployment fails**: the release is already published. Rerun the Docs workflow from
  the release tag; it does not affect the published artifacts.
- **The changelog needs a correction after publication**: the published tag is immutable.
  Correct `docs/changelog.json` on `release` for the next deployment, or ship a patch
  release that documents the correction.

## Local packaging

The release workflow runs the same steps on macOS:

```bash
pnpm --filter @veya/desktop build
pnpm exec vpx apps/desktop/build/package-macos.ts
pnpm exec vpx apps/desktop/build/verify-macos.ts
```

A restricted shell cannot mount a disk image, so local packaging may skip the dmg with a
warning and keep the zip; CI requires the dmg.

## What CI enforces

| Workflow          | Trigger                                   | Gate                                                                                           |
| ----------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| CI                | push to `release`, pull request           | `pnpm check`: format, lint, type check, unit tests, changelog data, docs parity and docs build |
| Release `check`   | `v*` tag, manual dispatch                 | the same check, plus tag/version/changelog agreement on a tag                                  |
| Release `macos`   | after `check`                             | `pnpm test:e2e`, packaging, packaged-app boot and CLI, release notes                           |
| Release `publish` | after `macos`, tag only                   | draft release with the generated notes and artifacts                                           |
| Docs              | published GitHub Release, manual dispatch | docs tests, build and GitHub Pages deployment from the tag                                     |
