# Holm adapter architecture

This document is for reviewers and contributors. For operator prerequisites and installation, start with [README.md](README.md). For reproducible checks and limitations, see [VERIFICATION.md](VERIFICATION.md).

## An optional deployment boundary

The normal TakeNote build continues to use the original Webpack configuration, `DEMO` selection, client API helpers, sagas and Express/GitHub server. Existing npm script values, root dependency versions, the root lockfile, Dockerfile and original README are not replaced.

The separate `scripts/build-holm.cjs` build:

- Compiles the existing React entry point and styles with optional tools pinned under `holm/tooling/`.
- Aliases `@/backend` to `holm/client/backend.tsx` and `@/sagas` to `holm/client/sagas.ts`.
- Defines `TAKENOTE_BACKEND=holm`, sets `DEMO=false`, and ignores `.env`. The aliases are the actual backend-selection mechanism; setting a shell flag alone does not turn the original Webpack build into a Holm build.
- Writes static production files to `holm/web/` and bundles the Fetch handler into `holm/api/main.js`.
- Does not overwrite the original `dist/`, Webpack files or dependency tree.

The default `src/client/backend/index.tsx` exports the original name, canonical URL and 50-second sync interval, with `isHolm=false` and empty Holm UI slots. The Holm implementation supplies node-authentication UI, save/error feedback and its own debounced save lifecycle.

### Why shared frontend files change

| Integration point              | Purpose                                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `src/client/backend/index.tsx` | Default implementation for the build-selected backend interface                                                   |
| `App.tsx`                      | Keep original routing by default; protect the Holm editor while leaving its landing page accessible               |
| `LandingPage.tsx`              | Reuse the original layout/artwork; supply accurate Holm storage/login copy and the account menu only in Holm mode |
| `AppSidebar.tsx`               | Add the Holm-only bottom-left account menu; the default backend renders no extra controls                        |
| `TakeNoteApp.tsx`              | Select the backend's sync interval, title and canonical URL                                                       |
| `NoteMenuBar.tsx`              | Select Holm save/error/recovery feedback instead of the default status display                                    |
| `SettingsModal.tsx`            | Keep original logout with a Holm unsaved-change guard, guarded import and deployment-specific About copy          |
| `slices/sync.ts`               | Add a Holm-only save-start action without replacing existing sync actions                                         |

These are integration changes, not a claim that the frontend is byte-for-byte unchanged. The original implementation remains the default; the compatibility evidence and unverified paths are disclosed separately. A PR-review follow-up also corrects the inherited Settings close control in both builds: it is a named native button with scoped icon styling and a visible focus outline. This accessibility change does not alter backend selection or persistence.

## Source and generated files

```text
holm/
  README.md                 user/operator setup and requirements
  ARCHITECTURE.md            implementation and review boundaries
  VERIFICATION.md            test commands, evidence and remaining gaps
  holm.json                 App Spec v1 identity, SPA and security headers
  holm.symbol.svg           normalized original TakeNote mark
  client/                   Holm transport, sagas, UI slots and browser shims
  server/main.mjs           Fetch API source
  shared/                   workspace validation, import and welcome compatibility
  tests/                    unit/API tests and loopback-only browser fixture
  tooling/                  optional compiler/test manifest and lockfile
  api/main.js               generated backend; release tags only
  web/                      generated frontend/identity; release tags only
  holm.generated.json       generated identity record; release tags only
scripts/build-holm.cjs       optional production build
```

Keep source, tests, the icon/configuration and the optional-tool lockfile in the PR. Do not add `node_modules`, `.env`, generated bundles or personal development logs to the source branch. Tests and fixture code are never bundled into the deployed handler. Only `web/` is publicly served.

The two lockfiles serve different purposes: the existing root `package-lock.json` preserves TakeNote’s dependencies, while `holm/tooling/package-lock.json` makes the optional compiler and browser-test tools reproducible. Neither is disposable build output. Likewise, the browser fixture and shared validation/import modules are test/runtime source, not generated files. Removing them would weaken verification or break the adapter.

Release packaging includes the generated files plus the original licence and emitted dependency legal notices in a separate commit/tag. This permits no-build installation without making minified bundles part of the upstream review diff. Published version tags must not be rewritten.

## Runtime and data flow

```text
Existing React editor and Redux state
  -> Holm sagas and transport (selected only by build:holm)
  -> same-origin /api/* requests
  -> bundled Fetch handler
  -> authenticated member's env.holm.app.member.ds
```

The backend exports a standard `fetch(request, env)` handler. It uses `env.holm.web.fetch(request)` for non-API routes, preserving static serving and SPA behavior. It does not start Express, use Node filesystem/native modules, or run background JavaScript on the node.

### Authentication

Every supported private API operation checks `env.holm.auth.getMember()` before member storage. `/api/me` returns a minimal profile and node-generated login, account and logout URLs; it does not expose the full member object or email. The browser uses same-origin session cookies. Sign-out is a POST to the node's logout URL, followed by navigation that clears private UI state.

The node owns `/auth/*`; the adapter does not implement OAuth, password tables or role management. A user's browser session is separate from the deployer's CLI credential. The server selects storage from the authenticated member, never from a caller-provided namespace.

### Workspace representation

Each member has one bounded document in their private `workspace` collection, selected with `{ key: 'default' }`. It stores schema version 1, a revision, saved timestamp, notes and ordered categories. Note/category IDs are retained independently of the DS document ID. The transient `draggedOver` field is normalized to false.

This follows TakeNote's whole-workspace save model and lets notes, category references and revision changes commit atomically. There is no manual database setup or seed job: a member without a stored record receives a starter workspace without a write, and storage is created on the first valid save.

### API contract

The original GitHub server is untouched. The Holm build implements compatible notes/category array views and adds an atomic snapshot endpoint and revision metadata:

| Endpoint                   | Holm behavior                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| `GET /api/me`              | Minimal profile, node auth/account URLs and workspace limit; 401 when signed out              |
| `GET /api/sync`            | Notes/categories snapshot, member identity, revision, saved timestamp and ETag                |
| `GET /api/sync/notes`      | Notes array compatibility view                                                                |
| `GET /api/sync/categories` | Categories array compatibility view                                                           |
| `POST /api/sync`           | Validate and transactionally save `{ notes, categories }`; return new revision/timestamp/ETag |

A write requires same-origin JSON, `If-Match: "workspace-N"`, and `X-Workspace-Member` matching the authenticated member. That header binds queued saves to the account that loaded them; it never selects a storage scope.

Inside a synchronous `member.ds.transaction`, the handler reads and compares the revision, writes the workspace and increments the revision. No storage operation is awaited and no network call occurs inside the transaction. A stale revision returns 409 without overwriting data.

Private responses use `Cache-Control: no-store`. Missing revision returns 428; invalid JSON 400; invalid workspace shape 422; oversized wire input 413; unacceptable origin 403; unsupported methods 405. Unknown API paths return JSON 404, not the SPA. Authentication is not delegated to client-side routing.

### Autosave and recovery

One saga worker owns loading, change detection and saving. It waits for successful hydration, ignores transient UI state, debounces data changes by approximately one second and serializes saves. Note metadata, categories and ordering are included, not just keystrokes. A later edit stays pending when an older save completes. The default build's original interval remains unchanged.

An initial load failure cannot enable a save of an empty workspace. Failed writes retain unsaved data and visible recovery controls. Conflicts or identity changes pause automatic saving; users export before reloading/reconciling. There is no unconditional overwrite, automatic conflict merge or durable offline queue. The Sync action remains an explicit retry path.

### Import, preferences and existing data

Preferences use the original browser-local settings mechanism. Private note content is not persisted to localStorage in Holm mode, and existing demo notes are never automatically uploaded.

The Holm-only JSON importer validates before updating Redux, merges same-name categories, remaps colliding note IDs and internal references, and preserves extra scratchpads as ordinary notes. Its delimiter scan advances through the text without regex backtracking and preserves the earlier treatment of malformed/nested tokens as literal text. It does not replace the default importer.

Welcome-template compatibility recognizes only the expected starter-note ID and exact prior generated text. Customized notes are left alone. Refreshes happen in read responses without writing storage, and a capacity guard prevents longer starter text from making a near-full workspace unloadable. Those legacy-template constants and tests are data-compatibility code, not disposable branding history.

### Account controls

The landing and sidebar account menus share the Holm account component. Signed-in profile photos fill the 40px avatar button without a decorative border; the named button retains its keyboard focus indicator and supports Escape, Tab and outside-click dismissal. The editor’s menu opens upward from the bottom-left sidebar, which keeps category scrolling separate so account access stays visible. It contains **Your Sign-Ins** and **Sign out**; both preserve the existing unsaved-change warnings. The settings gear and its original **Log out** button remain, while the extra Your Sign-Ins tab link and its optional `Tabs` slot have been removed. `Tabs.tsx` is back to the upstream implementation.

## HTML, identity and security boundaries

The build reuses the original name and artwork, copies original favicon/home-screen files, and retains licence notices. Explicit head links preserve authored icons. Holm-generated identity assets use the normalized mark and original blue.

Both `<div id="root"></div>` and `<div id="context-menu"></div>` must exist in generated HTML. The shared menus render through a React portal; omitting the latter crashes the editor when a menu opens. Browser regression tests cover this boundary.

`holm.json` enables SPA serving, disables analytics-script injection and restricts scripts/connections to the same origin. Inline styles are retained for the existing UI, and HTTPS images are allowed for Markdown. The node operator remains trusted and can access stored data; there is no end-to-end encryption.
