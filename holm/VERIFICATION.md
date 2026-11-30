# Integration verification and deployment record

Date: 2026-11-30. This is a **test deployment of the first Holm integration**, not a completed upstream release.

## Deployment

- URL: <https://mer-notes.fazt.sh>
- App ID: `holm_app_LPLCZZhNDbsi`
- Display name: **Notes**. The existing host and app ID are unchanged.
- Latest deployment: **generation 7**, Holm App Spec v1, 25 deployed files (about 3.3 MB uncompressed).
- Peer: `zyt-space`; host is within the existing Space grant.
- The initial deployment did not use `--force`. Later updates used it only for this same newly created app.
- CLI: 0.321.0; target node reports 0.325.0. Validation and deployment succeeded despite the version warning. Neither binary was upgraded.
- Source branch: `holm-adapter`; consult git history and the fork for commit/push status. No release tag, upstream PR, AppStore submission or additional maintainer message has been made.

## Automated checks

| Check | Result |
| --- | --- |
| Jest tests (101 original + 2 sidebar tests) | **103 passed, 24 suites** |
| API/client/import/welcome tests (`npm run test:holm`) | **41 passed** |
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

- Landing page returns HTTP 200 with the expected production bundle and independent branding.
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

**User confirmation:** after deployment, Merin reported testing the signed-in account and that everything worked fine. In the context of the reported menu bug, this confirms the fix in a real signed-in session. Detailed persistence, cross-browser, two-account isolation and conflict acceptance results were not individually reported.

## Required real-account acceptance

**Partially verified:** the user confirmed the deployed menu fix works while signed in. The full checklist below still needs explicit results; the confirmation is not treated as proof of every storage/isolation scenario. No user cookies or credentials were extracted or test sessions minted.

Use disposable content first:

- [ ] Sign in at the deployed URL, create a note/category and wait for the **saved-at timestamp**.
- [ ] Refresh; verify the exact text, category and favorite state remain.
- [ ] Open another supported desktop browser/profile, sign in to the same account and verify the note appears.
- [ ] Sign out; private API requests must return 401 and private content must leave the UI.
- [ ] Use a different real account and confirm it cannot see the first account's notes.
- [ ] Edit from two tabs; verify the stale tab shows a conflict and can export its unsaved work.
- [ ] Record any live runtime/DS/quota incompatibility before calling the port complete.

## Remaining program deliverables

- Original production build, Docker and upstream Cypress verification in a compatible environment; the local baseline constraints remain in BASELINE.md.
- Real-account acceptance above, including node-private storage isolation and persistence.
- Review of limits and release readiness; stress/limit behavior on the real node has not been established.
- Team tracker update with the deployed URL and issue link.
- Installable `holm/v0.1.0` release commit/tag including generated output, and a clean-node install test.
- 60-second demo and upstream PR, or a credited maintained fork according to the maintainer's response.

The implementation does not provide mobile support, offline queues, automatic conflict merging, version history or automatic backups. Keep exported backups of important notes while testing.
