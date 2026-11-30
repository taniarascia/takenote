# Pre-adapter baseline

Recorded 2026-11-30, before changing application source or dependency manifests.

| Item | Value |
| --- | --- |
| Upstream commit inspected | `e0eddbb9a21ae4cf4c4c7c183f29cfd666e08331` |
| App | TakeNote 0.7.2 |
| Branch | `holm-adapter` |
| Environment | macOS arm64, Node 22.23.4, npm 10.9.9 |
| Mode | Local demo (`DEMO=true` in ignored `.env`) |
| Deployment | None for this port |

This is a local baseline, **not a claim that upstream CI, Docker, every feature or the Holm adapter passes**. See [PORTING_PLAN.md](PORTING_PLAN.md) for the inspected contract and remaining release gates.

## Results

| Check | Result | Evidence / qualification |
| --- | --- | --- |
| Locked dependency extraction | Completed | `npm ci --ignore-scripts --legacy-peer-deps --no-audit --no-fund`; native install scripts, Cypress binary download and hooks were intentionally skipped |
| Original unit/component tests | **PASS** | `CI=true npm test -- --runInBand`: 23 suites, 101 tests; no snapshots |
| Original `npm run build` on this machine | **FAIL** | Webpack 5.1.3 throws `error:0308010C:digital envelope routines::unsupported` under Node 22 |
| Original Cypress command | **BLOCKED** | `npm run test:e2e` reports missing Cypress 5.4.0 executable; no upstream Cypress tests ran |
| Docker | **NOT RUN** | No Docker/Podman executable available in this environment |
| GitHub OAuth/repository mode | **NOT RUN** | No TakeNote OAuth application or GitHub repository credentials configured |
| Local demo through compatibility runner | **PASS, qualified** | Webpack compiles; `/` and `/app` return HTTP 200; editor opens |
| Isolated browser smoke checks | **PASS** | Checks listed below, using Playwright 1.57.0 in a fresh headless Chromium context |
| Holm sign-in/storage/isolation | **NOT IMPLEMENTED / NOT TESTED** | No app deployed yet |

The old Webpack CLI returned exit code 0 despite printing an uncaught build exception. Treat this build as failed; an exit status alone is insufficient evidence. Check compilation output and expected artifacts in subsequent build validation.

## Browser smoke coverage

A disposable, non-persistent browser context was used; these checks did not access or modify the developer's normal browser notes.

1. Create a note, type Markdown text, click Sync, and confirm localStorage contains the text.
2. Create a category, click Sync, and confirm localStorage contains it.
3. Reload and confirm the note text and category remain available.
4. Toggle Markdown preview and confirm the heading renders.
5. Favorite the note, click Sync, and confirm its favorite flag is persisted.
6. Open Settings -> Data management and download all notes as `notes.zip`.
7. Inspect the ZIP and confirm it contains the latest test-note text.
8. Confirm there are no uncaught browser errors during this flow.

These checks used **explicit Sync**, not an assertion of immediate autosave. The current source uses a 50-second periodic full-workspace sync. Full category movement/reordering, trash/restore, import/link preservation, keyboard shortcuts, mobile behavior and all failure paths have not been established by this smoke run. The original Cypress suite remains outstanding.

## Local demo workaround (not part of the release build)

The repository uses `node-sass` 4.14.1, which does not support this Node 22 / Apple Silicon combination. Its Travis config and Dockerfile target Node 12. There is no usable x86_64/Rosetta execution or container runtime in this environment.

A temporary runner outside the repository was used to preview the unchanged app:

- Installed the lockfile with lifecycle scripts disabled, without changing `package.json` or `package-lock.json`.
- Added ignored local `.env` with `DEMO=true`; no OAuth secrets.
- Loaded the original development Webpack configuration and supplied Dart Sass 1.32.13 to `sass-loader` in memory.
- Used a narrowly scoped resolver compatibility shim for `postcss/package.json` (PostCSS 8.1.1 uses a legacy folder export that modern Node no longer recognizes).
- Set `NODE_OPTIONS=--openssl-legacy-provider` for this development process only, to support old Webpack hashing.
- Started the development server on loopback port 3000, not a public interface.

No tracked application source, existing build configuration, Dockerfile, dependency manifest or lockfile was changed. The workaround does not demonstrate that the original install/build works under Node 22, and is not an approved production build strategy. Do not deploy its eval-based development bundle.

### Current local evidence and runner

These paths are temporary machine-local artifacts, not release dependencies:

- Unit test output: `/tmp/takenote-baseline-tests.log`
- Original build output: `/tmp/takenote-baseline-build.log`
- Cypress attempt: `/tmp/takenote-baseline-e2e.log`
- Browser smoke output: `/tmp/takenote-baseline-browser.log`
- Temporary tools: `/tmp/takenote-dev.gsI8sv/`
- Browser smoke script: `/tmp/takenote-dev.gsI8sv/baseline-check.cjs`
- ZIP inspected: `/tmp/takenote-dev.gsI8sv/baseline-notes.zip`

While that temporary directory and the repository remain in place, the preview can be started from the repository with:

```sh
NODE_OPTIONS=--openssl-legacy-provider node /tmp/takenote-dev.gsI8sv/start.cjs
```

Do not start a second copy if port 3000 is already occupied. The temporary runner is not portable installation documentation and may disappear when temporary files are cleaned.

## Existing behavior that affects the adapter

- Current saves replace the complete notes/categories workspace; no revision/conflict protection is present.
- The 50-second interval is unconditional, including while clean or while initial data could still be loading. Holm must not save an empty or partially loaded workspace over existing data.
- Only text editing explicitly sets `pendingSync`; category/favorite/trash changes also need dirty tracking in Holm mode.
- `syncSuccess` clears pending state unconditionally, even if a later edit occurred while a save was in flight.
- Save error text exists in Redux but is not passed to the current last-synced display.
- Logout clears auth state, not every data slice. Holm account switching needs explicit private-state cleanup and isolation tests.
- Default seed/about/landing copy says localStorage-only; Holm mode needs accurate wording without changing demo copy.
- Upstream explicitly does not support tablet/mobile UI. A backend port does not establish mobile support.

These are code-inspection findings, not claims that every failure was reproduced interactively. Adapter-specific safeguards belong behind the Holm opt-in boundary; unrelated upstream fixes belong in separate proposals.

## Remaining baseline and deployment prerequisites

1. Reproduce the locked standard build and Docker tests in a compatible isolated environment. If an end-of-life Node version is necessary, restrict it to the build/test environment; do not expose it as a server.
2. Run the upstream Cypress suite in a supported environment rather than treating the smoke checks as a replacement.
3. Keep the original unit suite green after introducing the backend seam; add tests for existing demo/GitHub selection as well as Holm.
4. Establish a reproducible separate Holm production build without silently upgrading the upstream dependency tree.
5. Before deployment, resolve or explicitly verify the observed CLI/node version difference: CLI 0.321.0, target node reporting 0.325.0. No upgrade was performed during this audit.
6. The Space inspection showed room for a new app and a 100,000,000-byte storage quota shared across apps. Recheck before deployment; this is not a per-user or per-note allowance. Node request-body limits must be checked separately.
7. No confirmed Holm runtime gap has been found yet because the private-storage proof of concept has not run. Record any gaps from that spike for the Holm team.
