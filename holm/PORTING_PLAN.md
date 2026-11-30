# TakeNote Holm adapter: backend map and implementation plan

Status: the first optional login/storage integration is implemented and deployed for testing. This document records the design; see [README.md](README.md) for current build/deployment steps and [VERIFICATION.md](VERIFICATION.md) for evidence and outstanding real-account checks.

- Inspected upstream commit: `e0eddbb9a21ae4cf4c4c7c183f29cfd666e08331` (TakeNote 0.7.2).
- Outreach: <https://github.com/taniarascia/takenote/issues/632>.
- On 2026-11-30 the issue was open with no comments; this is not maintainer approval. The program permits building after outreach while awaiting a reply.
- Baseline evidence and local compatibility constraints: [BASELINE.md](BASELINE.md).
- Platform reference: <https://holmhq.com/llms-full.txt>, particularly app model, raw Fetch handler, runtime namespace, authentication and request-body limits. Verify against the target node before implementation/deployment.

## 1. Scope and invariants

Add an optional Holm deployment, not a replacement application. Preserve the editor layout, note/category model, Markdown preview, search, favorites, trash, scratchpad, note links, import/export and keyboard shortcuts.

Existing npm commands, Docker configuration, demo mode and GitHub-backed mode retain their behavior. No dependency upgrades, broad refactors or reformatting in this PR. MIT licence and original attribution remain intact. The user subsequently clarified that this port should retain the original TakeNote name/logo; the local build follows that instruction without claiming maintainer endorsement. See README.md for the current branding decision and VERIFICATION.md for deployment status.

Holm-specific UI differences are limited to sign-in/account/sign-out, accurate persistence/privacy wording, and reliable save/error/conflict feedback. Do not describe the Holm edition as localStorage-only or promise that the node operator cannot access its data.

Initial exclusions: live collaborative editing, offline write queues, automatic conflict merging, automatic GitHub migration, version history and automatic backups. Preserve explicit JSON backup and Markdown/ZIP download. Browser-local preferences remain browser-local for v0.1 unless scope is deliberately expanded.

**Mobile caveat:** `LandingPage.tsx` explicitly says tablets and mobile devices are unsupported. This port does not add responsive/mobile support. Cross-device acceptance initially means two supported desktop browser sessions, not a promise of a working phone editor.

## 2. Existing data flow

```text
App mounts -> dispatch login -> saga chooses demo or GitHub authentication
  -> editor mounts -> dispatch loadNotes / loadCategories / loadSettings
  -> React controls dispatch Redux actions
  -> Redux holds the edited workspace in memory
  -> manual Sync / keyboard shortcut / 50-second interval dispatches sync
  -> saga writes localStorage or POSTs the complete workspace to Express
```

The app is Webpack-based, not Vite-based. `process.env.DEMO` is injected by `config/webpack.common.js`. A local `.env` takes precedence over its environment fallback; a Holm build must explicitly select Holm even if a developer still has `DEMO=true` locally. Preserve the existing truthy-DEMO behavior for non-Holm builds.

### File map

| File | Responsibility / adapter boundary |
| --- | --- |
| `src/client/api/index.ts` | Demo seed notes; localStorage reads/writes; preference persistence |
| `src/client/sagas/index.ts` | All current application HTTP calls; demo/GitHub branch; natural transport boundary |
| `src/client/types/index.ts` | Note/category objects and whole-workspace sync payload |
| `src/client/containers/App.tsx` | Initial identity lookup and demo/private routing |
| `src/client/router/{PrivateRoute,PublicRoute}.tsx` | Client-side route visibility; not server authorization |
| `src/client/containers/TakeNoteApp.tsx` | Initial loads; unconditional 50,000 ms full-workspace sync; unsaved-change unload guard |
| `src/client/containers/NoteEditor.tsx` | Editing and setting the existing pending-sync flag |
| `src/client/containers/{NoteMenuBar,KeyboardShortcuts}.tsx` | Explicit sync; edit commands |
| `src/client/slices/{note,category}.ts` | Data mutations, including metadata, category order and deletion |
| `src/client/slices/sync.ts` | Saves error text but clears pending state on every successful response |
| `src/client/components/LastSyncedNotification.tsx` | Displays syncing/unsaved/date, but not sync errors |
| `src/client/components/LandingPage.tsx` | Demo entry or GitHub authorize link with `scope=repo`; mobile exclusion |
| `src/client/containers/SettingsModal.tsx` | Profile/logout, preferences, JSON import/backup and all-notes ZIP export |
| `src/client/utils/helpers.ts` | Client-side Markdown/ZIP/JSON downloads and new-note construction |
| `src/server/router/*.ts` | Six existing Express routes listed below |
| `src/server/handlers/{auth,sync}.ts` | GitHub OAuth, repo creation and whole-workspace Git commits |
| `config/webpack.{common,dev,prod}.js` | Existing build paths, to preserve |

No Firebase, socket.io or active realtime client exists in this version. `serviceWorker.ts` contains a template fetch, but the current entry point does not register it; it is not an offline-sync implementation.

### Persisted shapes

```ts
interface NoteItem {
  id: string
  text: string
  created: string
  lastUpdated: string
  category?: string // category ID, not its name
  scratchpad?: boolean
  trash?: boolean
  favorite?: boolean
}

interface CategoryItem {
  id: string
  name: string
  draggedOver: boolean
}

interface SyncPayload {
  notes: NoteItem[]
  categories: CategoryItem[]
}
```

Preserve existing note/category UUIDs and category array order. DS generates its own top-level record ID; do not accidentally substitute it for a frontend note ID. `draggedOver` is transient UI state: normalize it to false on persistence/loading while retaining the frontend shape. Note titles are derived from text, not a separate persisted field. This version has categories, not a separate tags collection.

Favorites, trash, scratchpad and category membership are fields on notes. Deleting a category also clears references in notes. Permanent deletion removes notes from the array. Several navigation actions prune blank drafts, so dirty detection cannot watch only keystrokes.

Preferences use the `settings` localStorage key (including editor options, theme and sort preference); the open-settings-modal flag is excluded on save. Both demo and GitHub mode currently keep preferences locally.

## 3. Existing route contract

All Express routers mount below `/api`.

| Method / route | Current contract | Holm treatment |
| --- | --- | --- |
| `GET /api/auth/callback?code=...` | Exchanges GitHub code, sets `githubAccessToken`, redirects to `/app` | Not used in Holm mode; node owns OAuth |
| `GET /api/auth/login` | Reads GitHub identity; may create private `takenote-data` repo and initial commit; returns GitHub profile | Holm frontend instead calls new `GET /api/me` |
| `GET /api/auth/logout` | Clears the GitHub cookie; returns `{ message }` | Holm frontend instead POSTs to node-provided logout URL |
| `GET /api/sync/notes` | JSON array of `NoteItem` from GitHub `notes.json` | Preserve array shape, read member-private data |
| `GET /api/sync/categories` | JSON array of `CategoryItem` from GitHub `categories.json` | Preserve array shape/order, read member-private data |
| `POST /api/sync` | Body `{ notes, categories }`; commits both arrays to GitHub; success `{ message }` | Preserve body; transactionally save member-private workspace; add revision metadata |

GitHub errors are generally `{ message }` with status 400; missing auth is handled in middleware. The frontend only needs the sync response to indicate success, not its GitHub-specific message. Holm should return meaningful auth/validation/conflict/quota statuses rather than copying GitHub's generic 400 behavior.

Planned additions for Holm only:

- `GET /api/me`: minimal signed-in profile and node-generated auth/account URLs, or 401. Adapt `picture` to the existing profile UI's `avatar_url` if needed; do not expose unnecessary identity fields.
- `GET /api/sync`: one consistent `{ notes, categories, revision }` snapshot with an ETag. A shared in-flight load supplies both existing Redux loads; the separate array routes can remain compatibility views. This prevents combining notes from one revision with categories from another.
- `POST /api/sync`: require the loaded revision via `If-Match`; return a new revision/ETag after commit. Stale writes receive 409. The transport adapter adds the header without changing the editor's `SyncPayload` shape.

The exact auth metadata envelope and error schema should be captured in tests before frontend integration. Unmatched `/api/*` returns JSON 404, not SPA HTML. Wrong methods return 405. Successful and failed private responses use `Cache-Control: no-store`.

## 4. Proposed optional frontend seam

Introduce a small backend module with local, GitHub and Holm implementations. Preserve localStorage helper behavior and existing GitHub request behavior. Route the sagas through this interface rather than adding storage calls inside editor components.

The Holm-only build selects `TAKENOTE_BACKEND=holm`; without that selection retain today's DEMO/GitHub choice. Do not use `VITE_BACKEND`: this repository does not use Vite. A separate `npm run build:holm` will produce `holm/web/`, using an isolated build configuration and emitting production assets without dev-server code or eval source maps.

The common boundary needs identity lookup, logout, note/category loading and workspace saving. Existing local preference operations can remain unchanged. Shared workspace loading in Holm must finish successfully before writes are enabled; an API error must never be interpreted as an empty workspace to save back to the server.

## 5. Storage, authorization and save safety

### Storage proposal to validate in the first spike

Use `env.holm.app.member.ds`, never shared app storage for private notes. Start with one **bounded workspace document per member** containing `schemaVersion`, `revision`, `notes` and `categories`. Nested note IDs remain unchanged. This matches the current whole-workspace contract and makes note/category updates atomic without separate partial writes.

Verify the record-size and transaction behavior on the actual node before committing to this representation. Measure a realistic upper bound and document it. Holm's documented default request-body ceiling is 1 MiB, not the entire Space quota; the app must reject oversize workspaces clearly instead of truncating them. If the bounded snapshot is insufficient, revisit storage/API chunking before promising larger collections.

Use a short synchronous `member.ds.transaction(tx => ...)` to read/compare revision, create or update the singleton workspace and increment revision. Use only `tx` for writes inside the callback, with no `await`, network, KV or S3 writes. Verify rollback and conflict behavior, including initial creation races. Do not rely on timestamp precision for concurrency control.

No S3, realtime, outgoing HTTP, scheduled jobs, email API or app secrets are required for this initial port.

### Authentication and privacy

- On every private API request check the actual Holm member before accessing `member.ds`; no client-selected storage namespace or user ID.
- Return 401 while signed out. Client route guards alone are insufficient.
- Use `auth.getLoginURL('/app')` and `auth.getAccountURL('/app')`. Sign out is a same-origin **POST** to `auth.getLogoutURL()`, not the original GET logout flow.
- Preserve unsaved work or ask the user to export it before deliberate sign-out; after confirmed logout clear private in-memory state and reload. Never show old notes when a different account signs in.
- Bind queued saves to the identity that loaded them. Reject an expected-member mismatch against the actual authenticated member; never use that client value to choose a storage scope.
- No private-note fallback to shared localStorage keys and no automatic upload of existing demo notes. Use explicit backup/import for migration.
- Use same-origin JSON requests and verify cross-origin write rejection; never add permissive credentialed CORS. Validate methods, content type, payload fields, lengths, duplicate IDs and category references before mutation.
- Keep original attribution, but correct Holm-only landing/about text about persistence, privacy and GitHub requirements. Node operators can access stored data; this is not end-to-end encryption.

### Autosave and conflicts (Holm mode only)

- Debounce actual data changes (initial target about one second), including category edits, favorites, trash, ordering and imports; do not write on every keypress or clean timer tick.
- Do not persist transient selection/search/drag-hover state as meaningful changes.
- Serialize saves. `takeLatest` cancelling a saga is not evidence that an already-sent HTTP write was cancelled.
- Track a local edit generation. A response for an older snapshot must not clear newer unsaved edits. Send the next dirty snapshot only after the prior save is acknowledged.
- On failure preserve dirty state, offer retry/export and display the error. Handle 401, validation errors, quota failures and 413 distinctly.
- On 409 stop automatic saving, retain the local edits, and offer export/reload. Do not silently replace the server revision or retry with an unconditional overwrite. A lost success response may also require conflict recovery.
- No full offline editing promise. Warn while changes remain unsaved; do not depend on an asynchronous save during unload.

## 6. First live proof of concept

Before wiring the entire editor, prove the highest-risk auth/storage contract in a minimal test bundle:

1. Static page and `/api/me` work under the node's CSP and app-domain sign-in.
2. Member A saves one note and category, reloads and reads the same data.
3. Another browser signed in as A reads the same saved workspace.
4. Member B cannot read or overwrite A's notes, even with guessed IDs or forged member fields.
5. Signed-out reads/writes return 401, and POST sign-out invalidates the session.
6. Two writes against the same revision: one succeeds, the other conflicts without data loss. A failed transaction leaves the prior workspace intact.
7. Oversized/invalid data is rejected without replacing saved data. Record the actual node body/storage limits encountered.
8. Account links, browser Back after logout and account switching do not leak previous content.

Use actual separate visitor sessions for live isolation tests. Mock tests are useful but are not proof of node isolation. Ask the user to sign in when required; do not mint credentials or copy browser cookies. Report any Holm runtime gap to the Holm team rather than silently weakening this contract.

## 7. Build and release gates

The current local demo uses temporary compatibility tooling, not a proven portable release build. Resolve reproducibility without upgrading upstream dependencies in this adapter PR: first verify the locked original build/tests in a compatible isolated environment, then select a separate Holm-only build path. Do not commit node_modules or temporary runner files.

Planned deliverables:

```text
holm/
  holm.json
  holm.symbol.svg
  api/main.js
  web/                  built frontend; included in release tags
  README.md             install, privacy, limits and unsupported features
  PORTING_PLAN.md
  BASELINE.md
scripts/build-holm.*
```

Before shipping:

- [ ] First live proof of concept and security checks pass.
- [x] Optional backend seam and Holm-only UX integrated; original mode implementation retained.
- [x] Existing unit tests and new adapter tests pass.
- [ ] Original production build, Docker and upstream Cypress baseline verified in a compatible environment; known failures explicitly documented.
- [ ] Browser smoke tests cover both demo and Holm, including import/export and failed/conflicting saves.
- [x] Separate production build uses pinned tools; no secrets, runtime Node APIs or eval dev bundles deployed.
- [x] Current CLI validated/deployed successfully; `holm app validate ./holm --spec-v1` passes.
- [x] Deployed to an allowed host; URL/app ID recorded in VERIFICATION.md. Team tracker update remains manual.
- [x] Upstream TakeNote name/logo restored per the user's clarification; Holm identity generated and deployed as generation 8. See VERIFICATION.md for checks performed.
- [x] Tag `holm/v0.1.0` contains built files and was installed from Git as a new app/host on the existing test node without a build. See VERIFICATION.md for the commit, checksum and verification boundary.
- [ ] 60-second demo, upstream PR linked to #632 (or credited maintained fork), and Holm gap report prepared.

The initial planning step made no deployment or repository publication. The implementation is now deployed with user-reported real-account acceptance; source is pushed on `holm-adapter`, and the separate `holm/v0.1.0` packaging tag is published and install-tested. No upstream PR or additional maintainer message has been made. Legacy build/Docker/Cypress environment verification is deferred at the user's request. The user requested no tracker edit, chose to skip the demo video, and will report findings to Jikku in a meeting. Those choices do not establish that the original program requirements were completed or waived; see VERIFICATION.md for the current scope and evidence.
