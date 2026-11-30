# Optional Holm deployment

This is an independent deployment of [TakeNote](https://github.com/taniarascia/takenote), created by **Tania Rascia and contributors**, under its original MIT licence. The existing demo, GitHub backend, npm scripts and Docker configuration are retained. Holm is an additional, explicitly selected build target.

The Holm build retains the original **TakeNote** name and logo, following the user's clarified instructions. Attribution remains intact; this does not imply an official TakeNote service or maintainer endorsement. Maintainer outreach: [#632](https://github.com/taniarascia/takenote/issues/632). See VERIFICATION.md for whether the latest branding changes have been deployed.

**Status:** first login/storage integration deployed for testing, not a completed upstream release. See [VERIFICATION.md](VERIFICATION.md) for checks performed and remaining manual verification. The earlier audit is in [BASELINE.md](BASELINE.md), and the design is in [PORTING_PLAN.md](PORTING_PLAN.md).

## What this version does

- Reuses TakeNote's original landing-page structure, styles, screenshots and feature list. Only Holm-specific storage/login wording and a small top-right avatar/account menu differ. The landing page remains accessible while signed in.
- Uses the Holm node's sign-in and POST sign-out endpoints. Account management is available as **Your Sign-Ins** in the Settings sidebar and landing avatar menu; the editor toolbar retains the original saved-at timestamp.
- Stores notes, categories and category order in **member-private DS storage**.
- Keeps the editor, Markdown, search, favorites, scratchpad, trash, keyboard shortcuts and download UI.
- Autosaves approximately one second after data changes stop, including category and note-metadata changes. The Sync button remains available for explicit retries.
- Serializes saves and uses transactional revision checks to prevent silent cross-tab/device overwrites.
- Keeps edits made during an in-flight save pending until a later save succeeds.
- Shows load/save errors and offers export of unsaved changes. Failed loading never enables a write of an empty workspace.
- Preserves JSON backup/import and Markdown/ZIP export. Holm imports merge same-name categories, preserve unused note IDs, remap conflicting IDs and internal references, and keep additional imported scratchpads as ordinary notes instead of replacing the current scratchpad.
- Never automatically uploads the old demo's localStorage notes. Migration is explicit via JSON export/import.

## Branding decision

The earlier Holm preview used **Notes** and a separate notebook icon. The user subsequently clarified that this port should retain the original name and logo, so both build targets now use **TakeNote**. This supersedes the earlier local branding decision; it is not a claim that the upstream maintainer replied or endorsed the deployment. Any AppStore publication remains a separate approval step.

The landing page and footer reuse the original color and white SVGs. Browser favicons and home-screen artwork are copied from upstream assets, with explicit icon/manifest links that take precedence over Holm head injection. `holm.symbol.svg` is the original color logo's filled path normalized using `holm app identity symbol`; Holm-generated identity assets use that mark and the original blue `#5183f5`. The existing host and app ID should be retained on redeployment.

## Build locally

Use Node 22 (tested with 22.23.4). From the repository root:

```sh
# Extract the original locked dependency tree without its old native/Cypress install scripts.
npm ci --ignore-scripts --legacy-peer-deps --no-audit --no-fund

# Isolated optional compiler/test tools; does not upgrade the root dependencies.
npm ci --prefix holm/tooling

npm run build:holm
holm app identity generate ./holm
holm app validate ./holm --spec-v1
```

`build:holm` uses pinned esbuild/Dart Sass, selects the Holm backend modules through explicit build aliases, and defines `TAKENOTE_BACKEND=holm`. It does not load `.env`, so a local `DEMO=true` does not accidentally produce a demo deployment. It produces a production bundle without eval source maps or dev-server code.

- Frontend output: `holm/web/` (owned/replaced by this build). Original favicon/logo files and an authored `manifest.json` are included; identity generation deliberately preserves the authored favicons.
- Backend output: `holm/api/main.js` (bundled standard Fetch handler; no Node runtime required on the node).
- Original `dist/`, Webpack configs, root lockfile and root dependency versions are not changed by this build.
- `holm/tooling/package-lock.json` pins only the optional build/test tools.
- The original upstream build still requires a compatible environment; the Holm build is not evidence that old native dependencies work on Node 22.

## Test

```sh
CI=true npm test -- --runInBand
npm run test:holm

# Once per machine if a matching Chromium is not already installed:
node holm/tooling/node_modules/playwright-core/cli.js install chromium
npm run test:holm:browser
```

The browser suite starts its own **loopback-only port 3001** fixture and stops it afterward. It uses disposable browser contexts and in-memory member storage, not your real profile, notes or Holm sessions. The fixture's fake identities are test-only and are never included in the deployed API. Do not expose the fixture publicly. It is not a replacement for testing real Holm sign-in and member storage.

## Deploy

Use an existing peer and a host allowed by your Space:

```sh
holm @<peer> whoami --format json
holm @<peer> space show
holm @<peer> app deploy ./holm --spec-v1 --host <allowed-host>
```

Record the app ID. For subsequent deployments to **that same app/host you own**, add `--force`; do not use it to take over a different app. Deployment replaces application files, not the member-private notes in DS.

Only `web/` is public. Source, test fixtures and build tools outside `web/` are not public web files. The node needs no app-specific GitHub secret, external database, egress grant, email API, scheduled job, S3 bucket or realtime server for this version. Sign-in provider configuration belongs to the existing Holm node.

### Git installation / release tags

The `holm/v0.1.0` release tag contains the built `web/`, bundled `api/main.js`, `holm.generated.json`, app configuration, icon, documentation and licences. No npm install, compiler or Node runtime is required on the Holm node.

Install from the maintained fork on a host permitted by your Space:

```sh
holm @<peer> app install github.com/merinm488/takenote/holm@v0.1.0 --host <allowed-host>
```

Use a new host for a separate installation. Do not use this command to replace an unrelated app or assume it migrates data from an existing directory deployment. The main test deployment remains at `https://mer-notes.fazt.sh`; its host/app ID are not changed by the release installation test.

The development branch keeps generated files ignored. Release tags point to separate packaging commits with built output, `LICENSE`, `web/LICENSE.txt` and dependency legal notices included. Published version tags are immutable; never move one to different bytes, because Holm pins the release checksum. See [tagged release notes](https://github.com/merinm488/takenote/blob/holm/v0.1.0/holm/RELEASE.md) for package details and the current source branch's VERIFICATION.md for the successful fresh-install test and its scope.

This early adapter release is not an upstream TakeNote release or a claim that the deferred original production/Docker/Cypress checks passed. No upstream PR or AppStore publication is part of packaging it.

## Privacy and storage

Every private API checks `env.holm.auth.getMember()`. Storage uses only `env.holm.app.member.ds`, with no client-selected namespace. A workspace is one bounded document in the member-private `workspace` collection, with a schema version and revision counter. Its notes/categories/revision change in a single synchronous DS transaction.

API responses are `Cache-Control: no-store`. Same-origin JSON writes require a revision and the identity that loaded the workspace; the latter is compared against the authenticated member, never used to select a storage scope. Different-account writes are rejected. No private notes are copied into localStorage; editor preferences remain local to the browser.

**The node operator can access stored data.** This is not end-to-end encryption. Deleting a note does not erase copies retained in operator backups. Keep your own exported backups. Analytics script injection is disabled for this app, but that is not a claim that the node keeps no operational logs or traffic statistics.

## Limits and recovery

| Limit | Current behavior |
| --- | --- |
| Workspace | Maximum **512 KiB** of encoded JSON, including all notes/categories |
| Individual note text | Maximum **128 KiB** UTF-8 |
| Counts | Up to 1,000 notes and 200 categories, still subject to total size |
| Holm Space quota | Shared with your other apps; separate from the workspace limit |
| Mobile support | Not validated; no mobile editor redesign is included |
| Preferences | Browser-local; not synchronized across devices |

These conservative application limits keep whole-workspace sync below Holm's documented default 1 MiB request-body ceiling. A node owner can configure tighter limits. A first deployment is not a load-test guarantee at every limit.

- **Wait for the saved-at timestamp** before closing the tab. Unsaved changes are in memory, not an offline queue.
- **Connection/quota failure:** edits stay visible and dirty. Export a backup if needed, then use Sync after the problem is resolved. No endless automatic retry loop.
- **Conflict:** another tab/device saved a newer revision. Automatic writes pause. Export the unsaved backup, reload the latest version, and explicitly import/reconcile the changes. Reload without exporting discards local unsaved work.
- **Session expiry/account change:** saving pauses. Export unsaved work, then reload/sign in. Account switching cannot redirect the previous account's queued saves into the new account's storage.
- **Failed initial load:** do not assume the account is empty. The adapter disables writes; reload to retry.
- **Import validation failure:** the existing workspace is left unchanged and an error is shown. Oversized or malformed backups must be corrected before importing.

Not included: live collaborative editing, automatic conflict merging, offline write queues, automatic GitHub migration, version history, automatic backups, mobile redesign or unlimited storage.

## Display-copy updates

Landing and About copy is intentionally brief. The welcome note follows TakeNote's original introduction/source/features structure, preserving the original editor feature descriptions and updating the storage, sign-in and analytics wording for Holm. The UI no longer repeats desktop-only, operator-access, encryption or workspace-limit boilerplate; the actual trust model, limits and failure behavior remain documented above and are unchanged. An exact, untouched copy of any of the three previous generated welcome templates (including the Notes feature tour) is refreshed when read, without writing to storage during the read. Customized notes are never rewritten. If the longer feature tour would exceed a nearly full workspace's existing size limit, the old welcome copy is retained so the workspace remains loadable. The refreshed text is persisted only if a later normal save includes it.

## API contract

| Endpoint | Behavior |
| --- | --- |
| `GET /api/me` | Minimal member profile and node-generated login/account/logout URLs; 401 if signed out |
| `GET /api/sync` | Atomic notes/categories snapshot, member identity, revision and saved timestamp; ETag |
| `GET /api/sync/notes` | Compatibility array view |
| `GET /api/sync/categories` | Compatibility array view |
| `POST /api/sync` | `{ notes, categories }`, same-origin JSON, `If-Match: "workspace-N"`, `X-Workspace-Member`; transactionally saves or returns 409 |

Private access while signed out returns 401. Unknown API paths return JSON 404; unsupported methods return 405. Missing revision returns 428, invalid JSON 400, invalid shape 422, and oversized input 413. Node-owned `/auth/*` routes are not reimplemented by the app.
