# Integration verification and deployment record

Date: 2026-11-30. This is a **test deployment of the first Holm integration**, not a completed upstream release.

## Deployment

- URL: <https://mer-notes.fazt.sh>
- App ID: `holm_app_LPLCZZhNDbsi`
- Live display name: **TakeNote**, with the upstream logo restored. The existing host and app ID are unchanged.
- Latest deployment: **generation 8**, Holm App Spec v1, 28 deployed files (3,496,143 bytes uncompressed).
- Peer: `zyt-space`; host is within the existing Space grant.
- The initial deployment did not use `--force`. Later updates used it only for this same newly created app.
- CLI: 0.321.0; target node reports 0.325.0. Validation and deployment succeeded despite the version warning. Neither binary was upgraded.
- Source branch: `holm-adapter`; restored-branding source committed/pushed as `93c5af52fb6b67b3ae41d94823376807f82f9323`. The separate installable `holm/v0.1.0` tag is published and tested below. No upstream PR, AppStore submission or additional maintainer message has been made.

## Automated checks

| Check | Result |
| --- | --- |
| Jest tests (101 original + 2 sidebar tests) | **103 passed, 24 suites** |
| API/client/import/welcome tests (`npm run test:holm`) | **42 passed** |
| Separate production build (`npm run build:holm`) | **Passed** |
| Icon/identity generation | **Passed** |
| `holm app validate ./holm --spec-v1` | **Passed, zero errors/warnings** |
| Original demo browser regression | **Passed** using the previously documented local compatibility runner |
| Browser suite against isolated in-memory API fixture | **Passed**, including the app's restrictive CSP |
| Tracked root dependency lockfile and Webpack/Docker configs | Unchanged |

API/client/import tests cover unauthenticated rejection, minimal identity responses, private namespace selection, forged-member rejection, revision conflicts, transaction rollback, payload validation/limits, request methods/origins, failed hydration, serialized writes, quota recovery, sign-out method, dirty projection and safe backup merging.

Browser acceptance covers:

1. Signed-out landing and API rejection.
2. Debounced note autosave, without private note content in localStorage.
3. Category/favorite autosave without clicking Sync.
4. Reload persistence and Markdown preview.
5. A second session for the same member loads the notes; a different member cannot see them.
6. Edits typed during an in-flight save are retained by a later serialized save.
7. A stale tab cannot overwrite newer notes; its unsaved content remains exportable.
8. A failed initial load cannot write an empty workspace.
9. Backup import merges category references and autosaves; ZIP export contains the imported text.
10. Sign-out uses POST and clears private UI.
11. No uncaught JavaScript errors or CSP violations during these flows.

**Important boundary:** those signed-in browser/API tests use a loopback-only fake Holm environment with separate in-memory member namespaces. They verify the adapter's behavior, not the real node's member-storage implementation. Fake identities and the preview server are not in `api/main.js` or the public deployed files.

## Live checks

Verified with a real browser against the deployed host:

- Landing page returns HTTP 200 with the expected production bundle; generation 8 restores the original TakeNote name/logo while retaining attribution and the unofficial-deployment disclosure.
- Sign-in link uses the real node-generated URL and opens Holm's real login page, including its Google/Telegram options.
- Signed-out requests to `/api/me`, `/api/sync`, `/api/sync/notes` and `/api/sync/categories` return **401** with `Cache-Control: no-store`.
- Signed-out POST to `/api/sync` returns **401**.
- Unknown API routes return JSON **404** rather than the SPA.
- The served editor also rendered without runtime errors using intercepted fixture identity/data replies; this checked deployed assets, **not real authenticated access or storage**.
- App-level headers restrict scripts/connections to the same origin, disable framing, prohibit objects and set no-referrer/nosniff. Inline styles remain allowed for the existing React layout. External HTTPS Markdown images remain allowed.

A default Python urllib request was rejected by the fronting CDN with error 1010, while Chromium loaded the site normally. No CDN/security setting was changed to get around that client-specific refusal.

## Landing-page revision (generation 4)

The bespoke Holm landing page was removed. The Holm build now reuses the upstream landing component and stylesheet: original heading, light/dark screenshots, feature list, signup-panel shape and footer. Holm-specific slots supply corrected storage/login copy, preview attribution and a small top-right avatar disclosure. Public name/icon remain the existing temporary independent branding; no branding permission is claimed.

The account panel supports click, keyboard activation, Escape with focus restoration, outside-click dismissal and narrow viewports. Signed-out visitors get the real node sign-in link. Signed-in visitors can view the homepage and access Open notes, Account settings and POST sign-out; the editor route remains protected. The homepage does not fetch private note data.

The 101 original tests and 34 adapter tests remain passing. Expanded browser checks passed for the new layout/copy, both loaded screenshots, account-panel interaction and signed-in/signed-out routing, alongside the existing storage checks. A live browser verified generation 4's bundle, both screenshots, corrected text, avatar menu and real Holm sign-in destination without JavaScript errors. The original local demo landing retains its original demo wording and has no Holm avatar menu.

## Copy, navigation and name revision (generation 5)

The public Holm name is now **Notes**, including document title, node sign-in branding, generated icons/manifest, footer and welcome template. The host/app ID stayed the same. Landing copy now ends “Sign in to access your notes.” The requested desktop-only, operator-access/encryption and workspace-limit/conflict boilerplate was removed from landing, About and generated welcome text; actual limits, validation and conflict protections are unchanged.

The editor Account link moved to **Your Sign-Ins** in the Settings sidebar. The landing avatar uses the same link label. The toolbar reuses the original `LastSyncedNotification` timestamp, retaining pending/syncing/error states. Saves now record/return a server timestamp; reload restores it, with a read-only DS `_updatedAt` fallback for older records.

An exact, unedited copy of the old generated welcome is refreshed in the read response without a storage write. Custom-edited notes are not rewritten. Unit/API tests cover that boundary, and browser tests cover the restored timestamp (including after reload), Settings link placement, revised copy and rename. A real browser confirmed the live title, manifest and node sign-in branding. Deployed editor/Settings rendering was also checked with browser-intercepted fixture data, not a real signed-in storage session.

## Original-style welcome tour (generation 6)

The generated welcome note now mirrors TakeNote's original introduction, source link and 13-item feature tour. The first ten editor-feature descriptions are checked against the upstream demo source and remain identical; the deployment-specific bullets now describe Holm private storage, node sign-in and disabled analytics-script injection. The name remains Notes and original authors/source remain credited. No UI layout, permissions or storage limits changed.

Exact untouched copies of both previous Holm welcome templates refresh on read. Customized notes and unrelated IDs are preserved, and reads do not write to storage. A capacity guard retains the shorter old template if expanding it would exceed a nearly full workspace's existing size limit. Unit/API tests cover both template versions, the preservation boundary and capacity guard; the browser suite verifies the feature tour and all 13 rendered Markdown bullets.

## Context-menu fix (generation 7)

The note and category three-dot menus both reproduced a blank editor in the generation-6 Holm build: opening either menu raised React error #200 and unmounted `#root`. The original demo path, checked with the existing local compatibility runner in disposable browser contexts, opened both menus without errors.

The Holm HTML generator had omitted the upstream `public/template.html` mount point `<div id="context-menu"></div>`. The unchanged `ContextMenu.tsx` calls `ReactDOM.createPortal` with that element; without it the portal target is null. `scripts/build-holm.cjs` now preserves this sibling of `#root`. No shared menu components, storage behavior or original build configuration were changed.

The expanded browser suite failed against the old bundle with the reproduced React error, then passed after rebuilding. It now exercises both three-dot and right-click menus, note favorite toggling, category renaming, menu dismissal, autosave and continued editor rendering without browser errors. The 103 Jest tests and 41 adapter tests also pass; the Holm build, identity generation, validation and targeted code-formatting checks pass.

Deployed with the user's approval as generation 7 to the same `holm_app_LPLCZZhNDbsi` / `mer-notes.fazt.sh`, after confirming the host/app mapping and deployment authority. The node accepted 25 files (3,466,963 bytes). The deployment updated application files only; no Git release was published. Consult branch history for source commit/push status.

Live checks confirmed the restored mount point in the served HTML, a working landing page, and signed-out `/api/me` returning 401 with `Cache-Control: no-store`. A disposable browser loaded the deployed editor assets with browser-intercepted fixture API replies: both note/category three-dot and right-click menus opened and dismissed without clearing the editor, JavaScript errors or CSP violations. These assistant-run checks did not access or write real authenticated storage.

**User confirmation:** after deployment, Merin confirmed the menu fix works while signed in. Subsequently, after receiving the five-check live-account checklist (persistence, same-account access from another browser, different-account isolation, account management/sign-out, and conflicting edits), Merin reported: “done everything is working perfectly.” The results below are recorded as user-reported manual acceptance, not independently executed authenticated tests by the assistant.

## Original branding restored (generation 8)

The user clarified that the port should retain TakeNote's original name and logo. The deployed Holm build now uses **TakeNote** for the document title, footer, About tab, welcome note, manifest and Holm identity metadata. It reuses the exact original landing/footer SVGs, favicon and home-screen PNGs. The canonical Holm symbol is normalized from the upstream color logo, and generated identity assets use the original blue `#5183f5` with flat styling. Original author attribution and the unofficial-deployment disclosure remain. No maintainer approval is inferred from the user's instruction.

The generated welcome also recognizes the exact previous Notes feature tour, in addition to the two earlier templates. All three refresh only when untouched, without writing storage during reads; customized notes are preserved. Existing workspace limits, private storage, autosave, conflict handling and the context-menu fix are unchanged.

The 103 Jest tests, 42 adapter tests, expanded browser suite, production build, identity generation and Holm validation pass locally. Browser checks compare served landing/footer/favicon/PWA artwork byte-for-byte with upstream files and verify TakeNote titles and welcome text.

With the user's explicit approval, this build was deployed as generation 8 to the same `holm_app_LPLCZZhNDbsi` / `mer-notes.fazt.sh`, after checking ownership and validation. The node accepted 28 files (3,496,143 bytes). The deployment itself did not commit/push source or publish a release; subsequent source/tag publication is recorded below.

A live browser confirmed the TakeNote document/footer/manifest names, original artwork bytes, and the real node sign-in page displaying TakeNote. Anonymous `/api/me` remains 401 with `Cache-Control: no-store`. Deployed editor/welcome/About rendering and both menus also passed with browser-intercepted fixture API replies, without JavaScript or CSP errors. Those editor checks did not access or modify real authenticated storage.

## Git-installable release v0.1.0

Published with the user's approval:

- Git address: `github.com/merinm488/takenote/holm@v0.1.0`.
- Tag: `holm/v0.1.0` (annotated, immutable).
- Packaging commit: `95d7607fd54e5dfcc040d54d9beee05f7338a647`, based on source commit `93c5af52fb6b67b3ae41d94823376807f82f9323`.
- Includes built `web/`, bundled `api/main.js`, generated identity, configuration/icon, original `LICENSE`, public `web/LICENSE.txt`, and dependency legal notices. No `.env` or `node_modules` was committed. A targeted secret-pattern scan passed; this is not a complete security audit.
- The package was committed in a separate detached worktree and pushed as a tag, keeping generated files out of the source-only `holm-adapter` branch.

A fresh clone of the published tag contained all required artifacts and passed `holm app validate --spec-v1` without installing dependencies or running a build. Then the following actual Git installation succeeded:

```sh
holm @zyt-space app install github.com/merinm488/takenote/holm@v0.1.0 --host mer-takenote-install-test.fazt.sh
```

- Test host: <https://mer-takenote-install-test.fazt.sh>.
- New app ID: `holm_app_f5oSbW2zXmrI`; source reported by node: `git`.
- Resolved commit: `95d7607fd54e5dfcc040d54d9beee05f7338a647`; version: `0.1.0`.
- Recorded checksum: `h1:/ZhfoFFJ0zQG9UVoy//NxUYOY/bS+U9jb3bSRZB6/4k=`.
- Installed v1 deployment: 28 files, 3,496,143 bytes.
- CLI 0.321.0 / target node 0.325.0; no upgrade or build step was performed during installation.

Live verification on the newly installed app passed: TakeNote title/manifest and landing; served JS/CSS/images/favicons/legal notices byte-identical to the fresh tag clone; all four private GET endpoints and anonymous sync POST return 401; private responses use `no-store`; unknown API and source/test-file URLs return 404; the signed-out editor redirects to the homepage; the real node sign-in page displays TakeNote. Editor/welcome/Settings rendering and both menus passed with browser-intercepted fixture API replies, without JavaScript/CSP errors or real authenticated writes. An initial navigation waiting for the full page-load event timed out; subsequent HTTP and DOM-ready browser checks passed without changing app or CDN configuration.

**Scope:** this was a fresh app installation on the existing test node, not a newly provisioned node or a repeat of real-account storage acceptance on the new test app. The user's real-account acceptance on the main deployment remains recorded separately below. The separate unlisted test installation is retained for inspection. The main `mer-notes.fazt.sh` app retained ID `holm_app_LPLCZZhNDbsi`, source `deploy`, generation 8 and its previous update timestamp; it was not replaced or redeployed.

Evidence files: `/tmp/takenote-v010-install.json`, `/tmp/takenote-v010-fresh-validation.log`, `/tmp/takenote-v010-installed-info.json`, `/tmp/takenote-v010-main-info.json`, `/tmp/takenote-v010-install-smoke.log`; fresh clone `/tmp/takenote-tag-check.DgXCT0/repo`. Temporary files may later be removed; the commit, checksum and result are recorded here. Never move the published version tag; changes require a new version.

## Real-account acceptance

**User-reported pass:** the requested live-account checklist is complete based on Merin's confirmation. No user cookies or credentials were extracted or test sessions minted by the assistant. This does not establish load/quota limits, every core-feature edge case, or original-build compatibility.

- [x] Sign in at the deployed URL, create a note/category and wait for the **saved-at timestamp**.
- [x] Refresh; verify the exact text, category and favorite state remain.
- [x] Open another browser/profile, sign in to the same account and verify the note appears.
- [x] Open **Your Sign-Ins**; sign out and confirm private notes disappear and the editor requires sign-in.
- [x] Use a different real account and confirm it cannot see the first account's notes.
- [x] Edit from two tabs; verify the stale tab shows a conflict and offers export rather than silently overwriting newer changes.
- [ ] Record any live runtime/DS/quota incompatibility before calling the port complete.

Anonymous API rejection was verified separately by the assistant; the user's sign-out confirmation is a UI-flow result, not a recorded HTTP trace of session invalidation.

## Original deployment compatibility audit

A side-by-side comparison against unchanged upstream is recorded in [COMPATIBILITY.md](COMPATIBILITY.md). Original unit tests pass on both snapshots (101 upstream, 103 with the adapter). The same original-build and Cypress blockers reproduce on both under this Mac's Node 22 environment; the full typecheck also reports the same 33 dependency-declaration errors. Source-only typechecking passes when dependency declaration checks are explicitly skipped, without changing repository configuration.

An explicit full-source lint run found adapter-introduced import spacing and JSX escaping issues that the existing npm lint command missed. Those local cleanup changes now leave exactly the same single pre-existing lint error as upstream. Jest, Holm tests/build/validation, the Holm browser suite and the qualified original-demo smoke all pass afterward. No dependency or original build/Docker/CI configuration was changed. Docker and clean compatible-environment production/Cypress checks remain blocked, so upstream CI and full compatibility are not claimed green.

## Current user-directed scope

The user approved committing/pushing the current source and publishing/testing the Git-installable `holm/v0.1.0` package. Legacy Linux/Docker/Cypress environment work is deferred. The user requested no tracker edit, chose not to record a demo video, and will discuss the findings with Jikku in a meeting. These are scope decisions, not evidence that the original program's tracker/demo/compatibility requirements were completed or waived by the manager. No upstream PR or AppStore publication is authorized in this task.

## Remaining program deliverables

- Original production build, Docker and upstream Cypress verification in a compatible environment; see [COMPATIBILITY.md](COMPATIBILITY.md) for the current comparison and next checks, and BASELINE.md for the historical baseline.
- Complete any remaining core-feature coverage (such as trash/restore, category ordering, shortcuts and note links); the live-account checklist above is user-verified.
- Review of limits and release readiness; stress/limit behavior on the real node has not been established.
- Team tracker update with the deployed URL and issue link.
- 60-second demo and upstream PR, or a credited maintained fork according to the maintainer's response.

The implementation does not provide mobile support, offline queues, automatic conflict merging, version history or automatic backups. Keep exported backups of important notes while testing.
