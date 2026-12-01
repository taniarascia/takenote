# Verification and review checklist

This document separates automated evidence, contributor-reported manual acceptance and unverified behavior. See [README.md](README.md) for installation and [ARCHITECTURE.md](ARCHITECTURE.md) for the code boundaries.

## Reproduce the automated checks

Use the isolated Holm dependency-install/build instructions in the README. From the repository root:

```sh
CI=true npm test -- --runInBand
npm run test:holm
npm run build:holm
holm app identity generate ./holm
holm app validate ./holm --spec-v1

# Only if the matching browser is not installed:
node holm/tooling/node_modules/playwright-core/cli.js install chromium
npm run test:holm:browser
```

The browser suite starts a loopback-only fixture on `localhost:3001` and stops it afterward. Leave that port available. It uses disposable browser contexts and fake member namespaces in memory, not a user's browser profile or production credentials. Do not expose this fixture publicly or include it in `web/` or the API bundle.

`test:holm:browser` uses the existing built files, so rebuild first after frontend changes. `holm app validate` checks ingestion, not execution of the app or correctness of the node's private storage.

## Recorded results

Checks recorded on 2026-11-30 using macOS arm64, Node 22.23.4 and npm 10.9.9. Holm CLI 0.321.0 and node 0.325.0 were used for deployment/install checks; their version warning did not prevent those operations.

| Check                                                       | Result and scope                                                                                     |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Original unit/component suite plus sidebar regression tests | 103 passed, 24 suites; 101 tests belong to the original suite                                        |
| Holm API/client/import/welcome tests                        | 42 passed                                                                                            |
| Separate Holm production build                              | Passed                                                                                               |
| Identity generation and App Spec v1 validation              | Passed, zero validation warnings                                                                     |
| Holm browser suite                                          | Passed against the loopback-only fixture using headless Chromium                                     |
| Original demo smoke                                         | Passed using the qualified compatibility runner described below, not the unmodified production build |
| Live unauthenticated checks                                 | Landing/sign-in destination, private API rejection and source-file exclusion passed                  |
| Git-tag installation                                        | Passed as a new app on the existing test node, without a build step                                  |
| Real-account acceptance                                     | Reported successful by the contributor; distinct from automated fixture tests                        |

No separate Firefox or Safari acceptance has been recorded. Automated Chromium testing is not a claim that every browser, device or Holm version was tested.

### PR #633 review follow-up (2026-12-01)

The follow-up addresses the findings without changing the original deployment configuration or weakening the quality gate:

- The inherited Settings close control is now a named native button, with scoped styling to retain its icon appearance and provide a visible focus outline. This small accessibility correction applies to both default and Holm builds. Default-backend Jest tests cover its semantics, click, Escape and outside-click behavior; Chromium checks cover focus, Tab navigation, Enter and Space.
- Holm backup imports scan delimiters monotonically instead of using the backtracking reference regex. Tests preserve short/full links, ambiguous or unknown references, malformed/nested text and maximum-size unmatched-brace input. An additional local comparison of 3,000 deterministic mixed-token cases matched the previous importer.
- The localhost-only browser fixture constructs its Request authority from a constant and accepts only validated origin-form targets. Tests reject external/ambiguous targets, preserve bodies and queries, and confirm that local API/static dispatch does not call network fetch. The fixture remains outside the deployed bundle. Constructing a Request is not an outbound request; no production SSRF was demonstrated by the original alert.

Follow-up checks passed: **106 Jest tests / 25 suites**, **52 Holm tests**, the expanded Chromium fixture suite, the Holm build, identity generation and validation (zero warnings), and targeted lint/format checks. At that stage the new build was **not yet deployed**, and the immutable `holm/v0.1.0` release was not replaced. Later preview deployments are recorded below. The original-build/Docker/Cypress limitations below remain outstanding; these checks are not a substitute for them.

### Link-preview refresh (2026-12-01)

The previous directory deployment was updated in place (app `holm_app_LPLCZZhNDbsi`, generation 9). Preview metadata now uses TakeNote's original package description and explicitly links the original `public/logo512.png` pencil artwork for Open Graph and Twitter. Developer credits and licences remain unchanged. Build with `HOLM_PUBLIC_URL` as documented in the README to retain the explicit image URLs.

Checks passed: **56 Holm tests**, the Chromium fixture suite, build, identity generation and App Spec v1 validation (zero warnings). Live HTML contains the new description/image tags; the served preview PNG matches the upstream file byte-for-byte. Anonymous private APIs still return 401; unknown APIs and private source/test paths return 404. A fresh Chromium context verified the landing, signed-out editor protection and node sign-in link with no uncaught errors. Authenticated production note persistence was not retested.

The initial hostname-move plan required a node operator to attach the new host to the existing app ID. The user instead requested a **separate deployment**, so `mer-takenote.fazt.sh` is now live as app `holm_app_9H9KSsItnoLC`, generation 1. It was built with `HOLM_PUBLIC_URL=https://mer-takenote.fazt.sh` and deployed without `--force`. The original app and its notes remain on the previous deployment; no notes were migrated or removed.

The new build passed all 56 Holm tests, the Chromium fixture suite and v1 validation. Live Chromium checks verified HTTPS, landing, the updated description, the byte-identical upstream pencil image, canonical URLs on the new host, anonymous API rejection, private-file exclusion and sign-in navigation with no uncaught browser errors. The old site still returns 200. Authenticated production persistence on the new app remains a manual acceptance step.

### Repeatable preview deployment (2026-12-01)

`npm run deploy:holm:preview` is the manual deployment entry point for `mer-takenote.fazt.sh`. It pins the peer, host and durable app ID, checks the target before building and before publication, and stops on failed tests, validation or an unexpected receipt. Five mocked-command tests cover the target, build origin, failure paths, final target recheck and no automatic retry. No credentials or deployment-on-push workflow were added.

The complete command ran successfully against app `holm_app_9H9KSsItnoLC` (generation 2), including **61 Holm tests**, the Chromium fixture suite, production build, identity generation and validation (zero warnings). **106 Jest tests / 25 suites** also passed. Live checks confirmed the new host’s description/image URLs and byte-identical original pencil PNG. The previous deployment was not updated by this command.

### Original footer restored (2026-12-01)

Removed the adapter-preview paragraph and extra backup reminder from the landing footer, together with their unused component slot and styling. The original TakeNote name, artwork, Source, Issues and Contributors links remain; licences and deployment documentation are unchanged. A browser regression asserts the exact original footer text and link destinations.

The manual preview command deployed this change to `mer-takenote.fazt.sh`, app `holm_app_9H9KSsItnoLC`, generation 3. All **61 Holm tests**, **106 Jest tests / 25 suites**, the Chromium fixture suite, build and v1 validation passed. A live Chromium comparison confirmed that the preview footer matches `takenote.dev` in text, link destinations and paragraph count.

### Sidebar account menu and full-size avatars (2026-12-01)

Signed-in photos now fill the 40px account button without an outer border on both the landing page and editor. A bottom-left sidebar avatar opens an upward account menu with **Your Sign-Ins** and **Sign out**. The extra settings-navigation link and `Tabs` extension were removed; the original settings gear and **Log out** button remain. Unsaved-change confirmation is retained for both account actions.

Checks passed: **107 Jest tests / 25 suites**, **61 Holm tests**, expanded Chromium fixture acceptance, targeted lint/format checks, TypeScript with `--skipLibCheck`, build, identity generation and v1 validation. Browser checks cover photo sizing, no-photo fallback, dark styling, keyboard/focus/outside-click dismissal, a scrollable 40-category list, popup hit-testing at minimum sidebar width, cancelled account actions with unsaved work, and both logout entry points.

The preview was deployed in place at `mer-takenote.fazt.sh` (app `holm_app_9H9KSsItnoLC`, generation 4). Served JS/CSS matched the local build byte-for-byte. Live rendering checks used intercepted read-only profile/workspace fixtures, with no real member session or private writes; they verified the new avatar/menu and preserved settings logout. Anonymous `/api/me` still returned 401. Real Google-session and authenticated production persistence checks remain manual acceptance steps.

### Original developer welcome restored (2026-12-01)

The starter note now matches the upstream Markdown in `src/client/api/index.ts` exactly except for two storage-related passages: the introductory demo/local-storage limitation and the **No database** bullet now describe account-backed storage and export. The original heading, source link and remaining feature text are restored; no adapter branding is added. The original default-backend source itself is unchanged.

The prior TakeNote template joins the three older exact templates retained for compatibility. Refresh still requires both the known starter-note ID and byte-identical generated text, with no writes on read. Tests cover all four versions, preservation of custom/whitespace edits, unchanged current notes, no recreation of deleted welcome notes and the workspace-size guard.

All **63 Holm tests**, **107 Jest tests / 25 suites**, browser acceptance, build and v1 validation passed. The compiled API bundle also returned the new template for an empty in-memory account without writing storage. Deployed to `mer-takenote.fazt.sh`, app `holm_app_9H9KSsItnoLC`, generation 7; the live landing still returned 200. No production member data was read or edited for verification.

### Automated coverage

API/client tests cover authenticated storage selection, anonymous rejection, forged-member rejection, revision conflicts, transactional rollback, shape/size validation, methods/origins, failed loading, serialized saves, quota-error recovery, POST sign-out, dirty-state projection and backup merging.

Welcome tests cover fresh content, recognition of all four prior generated templates, preserving customized/unrelated notes, read-only refreshes and a capacity guard.

Browser checks cover:

- The original landing layout, TakeNote identity and artwork, account-menu interaction, and signed-in/signed-out routing.
- Note/category/favorite autosave, reload persistence, Markdown preview and saved timestamps.
- Same-member/different-member fixture namespaces and edits during an in-flight save.
- Conflict recovery/export, failed-load write protection, backup import and ZIP export.
- Both three-dot and right-click menus, favorite toggling, category renaming and continued editor rendering.
- Sign-out UI cleanup and absence of uncaught JavaScript/CSP errors.

These tests verify the adapter's behavior against a simulated Holm contract. They do **not** independently establish the production node's authentication or member-storage isolation.

## Live acceptance

The current contributor-run preview is [mer-takenote.fazt.sh](https://mer-takenote.fazt.sh). The previous deployment remains live with its original data. These are separate apps, not upstream-operated TakeNote services. The real-account acceptance evidence below was recorded on the previous deployment.

A real browser verified the landing page, original artwork, manifest, real node-generated sign-in destination and anonymous private-API rejection. Some deployed-editor rendering checks intercepted API replies in the browser; those are asset/UI checks, not authenticated storage tests. No production sessions were fabricated or browser cookies extracted.

The contributor separately reported completing these real-account checks:

- Save notes/categories/favorites, wait for the timestamp and retain them after refresh.
- Retrieve saved notes from another browser/profile using the same account.
- Confirm a different account cannot see the first account's notes.
- Use account management and sign out, with private content leaving the UI.
- Observe a conflict/export option rather than silent overwrite when editing from stale tabs.

This is reported manual acceptance, not an independently captured HTTP trace of every scenario. Stress/quota boundaries and every core-feature edge case remain outside that evidence. Before relying on a new deployment, repeat the [installation verification](README.md#verify-the-installation) with disposable notes and record its actual results.

## Git installation

The contributor's published `holm/v0.1.0` tag points to packaging commit `95d7607fd54e5dfcc040d54d9beee05f7338a647`, based on source commit `93c5af52fb6b67b3ae41d94823376807f82f9323`. It includes the built frontend/backend, identity files, licences and dependency notices. The source branch does not track generated output.

A fresh clone of that tag validated without `node_modules` or a build. Actual installation using `holm app install github.com/merinm488/takenote/holm@v0.1.0` succeeded at a separate host, [mer-takenote-install-test.fazt.sh](https://mer-takenote-install-test.fazt.sh), without replacing the main preview. The installer resolved the expected commit/version and recorded:

```text
h1:/ZhfoFFJ0zQG9UVoy//NxUYOY/bS+U9jb3bSRZB6/4k=
```

The node reported source `git`, with 28 deployed files and 3,496,143 bytes. Served JS/CSS/images/favicons/legal notices matched the fresh clone byte-for-byte. Anonymous private API reads/writes returned 401 with `no-store`; unknown API and private source/test-file URLs returned 404; the protected editor redirected signed-out visitors; real node sign-in branding was correct. Editor/menu rendering also passed with intercepted fixture replies.

This establishes a fresh **app** installation on an existing Holm node, not a newly provisioned node or repeated real-account storage acceptance on the install-test app. Version tags are immutable; future changes require a new tag rather than replacing these bytes.

## Original deployment compatibility: remaining gaps

The inspected upstream baseline is `e0eddbb9a21ae4cf4c4c7c183f29cfd666e08331` (TakeNote 0.7.2). Separate source snapshots of upstream and the adapter were compared using the same installed dependency tree. That tree had lifecycle scripts disabled; this was not a clean full-install test.

Confirmed unchanged: existing npm script values, root dependencies/devDependencies and lockfile, Dockerfile, `.dockerignore`, Travis configuration, original Webpack/Jest/Cypress configuration, root README, and original client API helpers and sagas. Small shared frontend integrations are listed in ARCHITECTURE.md rather than described as zero source changes.

| Check                                             | Observed baseline and adapter result                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Unit tests                                        | 101 passed on upstream; 103 passed with the adapter                                                                         |
| Original production build on Node 22              | Both fail with old Webpack/OpenSSL incompatibility; neither produced `dist/index.html`                                      |
| Native Sass                                       | `node-sass` 4.14.1 does not support this arm64/Node 22 combination                                                          |
| Original Cypress suite                            | Neither ran: the Cypress 5.4.0 executable was absent                                                                        |
| Docker image/runtime                              | Not run; no Docker/Podman runtime available in the test environment                                                         |
| Full TypeScript check                             | Both reported the same 33 missing `JQuery` declaration errors in `@types/testing-library__cypress`                          |
| Source check with `--skipLibCheck`                | Passed; no such setting was added to the project and it is not a full-build fix                                             |
| Explicit full-source lint                         | One identical pre-existing formatting error in `src/client/containers/NoteList.tsx`; introduced style issues were corrected |
| Real original GitHub OAuth/repository integration | Not exercised with configured OAuth credentials                                                                             |

The old Webpack CLI returned exit code **0 despite printing a build exception**. A build must be judged by compilation output and artifacts, not that exit code alone.

The original-demo smoke used a local-only runner with Dart Sass, a narrow PostCSS metadata-resolution shim and `--openssl-legacy-provider`. It exercised note/category creation and explicit sync, reload persistence, preview, favorites and ZIP download without changing tracked upstream build files. This is qualified regression evidence, not a portable production build or a replacement for Cypress.

Full original-build/Docker/Cypress checks still need a compatible isolated environment; that work has not been completed. Do not run an end-of-life Node server publicly, silently upgrade upstream dependencies, or claim upstream CI is green. The inspected upstream commit exposed no GitHub status contexts or check runs establishing that claim.

## Remaining acceptance checks

These are outstanding checks, not known feature failures:

- [ ] Exercise trash, restore and permanent deletion on Holm, then reload.
- [ ] Reorder categories and move notes between them, then reload.
- [ ] Verify the original keyboard shortcuts and internal note links.
- [ ] Record any additional browser coverage; Firefox and Safari are not yet verified.
- [ ] Complete the original production-build, Docker and Cypress comparison in a compatible isolated environment, or explicitly agree on the outstanding limitations during review.

Real-node load/quota behavior has not been stress-tested. The existing automated size checks and simulated quota failures are not equivalent to exhausting a production Space. Use a disposable test deployment for any further limit testing.

## Before submitting or merging

- Review the final diff against the current upstream branch and follow [CONTRIBUTING.md](../CONTRIBUTING.md).
- Keep source, tests and reproducible optional tooling in the PR; leave built output in versioned packaging tags.
- Disclose the compatibility gaps above instead of asserting every existing deployment is verified unchanged.
- Record which real browsers and core features were actually checked; document unsupported features in README.md.
- Preserve the original licence/credits and all generated legal notices.
- Link the proposal issue and provide reproducible commands. No upstream acceptance or merge is implied by a working contributor deployment.
