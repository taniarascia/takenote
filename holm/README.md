# Optional Holm deployment for TakeNote

## Why this exists

This integration is an optional alternative, not a replacement for your existing TakeNote setup. If you already use the demo, Docker or the GitHub-backed version, there is no migration or configuration change to make: continue using your current deployment path. The normal demo/GitHub backend selection, existing npm commands, Docker and Webpack configuration, and root dependency versions are retained. Holm is selected only by the separate `npm run build:holm` command.

The goal is to let people who use Holm run TakeNote with the node's sign-in and private storage instead of configuring TakeNote's GitHub OAuth application and granting it private-repository access. The original editor, Markdown features, categories and exports are reused. The upstream maintainers are not being asked to operate a hosted service.

There are small integration points in the shared frontend, not a second editor or a wholesale rewrite. [ARCHITECTURE.md](ARCHITECTURE.md) explains those changes. Preserving the existing setup is a design constraint, not a claim that every legacy environment has been tested: [VERIFICATION.md](VERIFICATION.md) records the passing checks and remaining compatibility gaps.

Context: [proposal #632](https://github.com/taniarascia/takenote/issues/632). TakeNote remains credited to **Tania Rascia and contributors**, under its original MIT licence. The name and artwork are retained; the contributor-run deployment and release are not claims of upstream endorsement.

**Live contributor-run preview:** [mer-takenote.fazt.sh](https://mer-takenote.fazt.sh).

## Documentation map

- **Installing or operating the app:** continue with this guide.
- **Reviewing the implementation:** read [ARCHITECTURE.md](ARCHITECTURE.md).
- **Running tests or assessing readiness:** read [VERIFICATION.md](VERIFICATION.md).

## What is Holm?

[Holm](https://holmhq.com/) is a self-hosted application platform for individuals and small teams. A **node** is a running Holm server and its durable state. Holm runs as one Go binary with SQLite-backed state and provides app hosting, sign-in and storage. A **peer** is a saved CLI connection to a node. A **Space** groups apps, deployment permissions, allowed hostnames and quotas on that node.

A Holm App Spec v1 app consists of static files in `web/` and an optional JavaScript Fetch handler in `api/main.js`. Applications are built before deployment; the node does not run npm, Webpack or a Node.js application server.

This adapter uses static hosting, node sign-in and member-private document storage. It does not require Holm realtime, object storage, scheduled jobs, an external database, outgoing API grants or app-specific secrets. The node's chosen sign-in provider may itself require operator configuration and external services.

**Separate licences:** TakeNote is MIT-licensed. Holm is a separate, closed-source product distributed under the [Holm Usage License](https://license.holmhq.com/v1/). Review its current terms before installing or operating it.

## Read and understand before installing

- [TakeNote's existing documentation](../README.md) describes the original application and deployment options.
- [Holm overview](https://holmhq.com/) explains the platform.
- [Holm documentation](https://holmhq.com/docs/) covers installing a node or CLI, provider setup and backups. If someone already hosts a node for you, start with [Join someone’s node](https://holmhq.com/docs/join/) rather than setting up another server.
- [Holm's complete technical reference](https://holmhq.com/llms-full.txt) is useful for operators and coding assistants. Relevant sections are **Core concepts**, **Installation**, **Peers and remote operation**, **App model**, **Authentication and authorization**, **Networking and routing**, **Persistence, backup and portability**, and **Security and trust model**. Contributors should also read **Raw Fetch handler** and the storage/transaction parts of **Runtime namespace reference**.

In particular, understand that deployment credentials and browser sign-in are different; DNS alone does not create an app route; and private storage isolates members but does not hide their data from the node operator.

## Requirements and responsibilities

| Requirement                                                               | Who provides it?                                                     |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| A running Holm node with persistent storage and App Spec v1 support       | Node operator, or an existing node you are invited to use            |
| Holm CLI and an authenticated peer with permission to publish the app     | Person installing the app                                            |
| An allowed app hostname, working DNS and HTTPS for public use             | Node operator; Space members use their granted hostnames             |
| At least one sign-in method enabled for the app's domain                  | Node operator                                                        |
| Available app/storage quota, appropriate request limits and a backup plan | Node operator and app owner                                          |
| A supported desktop browser                                               | App user; no mobile redesign is included                             |
| Git, Node 22 and npm                                                      | Only when building from source, not when installing the prebuilt tag |

The tested combination is **Holm CLI 0.321.0 and node 0.325.0**. Use versions compatible with the current Holm documentation; older versions and every future release have not been established by these tests. Holm is pre-1.0, so check compatibility before upgrades.

### What must be configured in Holm?

1. **Obtain a node.** Join an existing operator's Space using their invitation, or follow the official Holm installation guide to run your own. Installing only the CLI does not create a hosted server. Review and accept platform terms yourself; do not copy someone else's credentials or licence-acceptance command blindly.
2. **Connect the CLI.** Follow the official peer/join instructions and save the intended connection. Keep credentials outside this repository and all deployed files.
3. **Choose the app host.** Confirm that it is permitted by your Space and resolves to the node. Public deployments need working HTTPS. A Space member should ask the operator for DNS/provider changes, not obtain broader admin credentials.
4. **Enable browser sign-in.** The node operator configures an appropriate provider, either node-wide or for the app host. Holm's initialization/admin password is not a normal TakeNote user login. No TakeNote-specific GitHub OAuth app or private-repository permission is needed in Holm mode.
5. **Check capacity and backups.** The bundle is approximately 3.5 MB, with member workspaces stored separately. Space quotas are shared with other apps; inspect the actual allocation rather than assuming the default 100 MB is all available to TakeNote. The HTTP request limit must accommodate the app’s workspace payloads, up to 512 KiB. The app does not configure provider credentials, quotas, DNS, TLS or node backups for you. Follow Holm's backup/restore procedure rather than assuming a copy of a live SQLite file is a complete backup.

There is no separate database to create, schema migration to run, or TakeNote secret to enter in Holm. The adapter creates the member-private workspace record on the first valid save.

App visitors do not need deployment credentials. Any member who can sign in under the node's app-host policy can use their own private workspace; Space publishing permissions are for the installer. Operators who need restricted sign-up must configure that policy on the node.

Keep the frontend and API on the same origin. Node-owned `/auth/*` routes must not be replaced by app files or a custom login server.

## Choose one installation path

- **Path A: install the prebuilt Git tag** if you want to use the existing release.
- **Path B: build and deploy from source** if you want to change or review the implementation.

Do not run both against an occupied host expecting an automatic migration between installation types.

### Check the destination first

Replace these example values with your existing peer and permitted hostname. Use the same shell for the following commands:

```sh
PEER='your-peer'
APP_HOST='your-permitted-app-host.example.com'

holm --version
holm peer list
holm @"$PEER" whoami --format json
holm @"$PEER" space show
```

These inspection commands assume a human member credential with the relevant read permissions. If access or the host grant is missing, stop and ask the operator. A configured CLI peer does not sign you into the app in your browser.

### Path A: install the prebuilt Git tag

The contributor's fork publishes the independent `holm/v0.1.0` package:

```sh
holm @"$PEER" app install github.com/merinm488/takenote/holm@v0.1.0 --host "$APP_HOST"
```

The installer retrieves the `holm/` folder from that tag. It includes `web/`, bundled `api/main.js`, configuration, identity files and licences. **No build runs during installation.** No local Node/npm setup is needed for this path.

Record the returned app ID, commit and checksum. Open the printed URL and complete the verification steps below. This is a release from the contributor's fork, not an upstream TakeNote release. See the [tagged release notes](https://github.com/merinm488/takenote/blob/holm/v0.1.0/holm/RELEASE.md) and [installation evidence](VERIFICATION.md#git-installation).

### Path B: build and deploy from source

Use a separate checkout so the Holm build's dependency-install procedure does not disturb a working legacy development environment. Before upstream integration, the adapter is available on the contributor's branch:

```sh
git clone --branch holm-adapter https://github.com/merinm488/takenote.git takenote-holm
cd takenote-holm

# Tested with Node 22.23.4 and npm 10.9.9.
# Extract the original locked dependencies without old native/Cypress install scripts.
npm ci --ignore-scripts --legacy-peer-deps --no-audit --no-fund

# Install the separately pinned optional build/test tools.
npm ci --prefix holm/tooling

HOLM_PUBLIC_URL="https://$APP_HOST" npm run build:holm
holm app identity generate ./holm
holm app validate ./holm --spec-v1
holm @"$PEER" app deploy ./holm --spec-v1 --host "$APP_HOST"
```

The skipped root install scripts mean the old native Sass and Cypress binaries are not installed. This is a **Holm build recipe**, not a replacement for the original project's installation instructions. The optional build uses esbuild and Dart Sass without changing the root dependency versions or Webpack configuration.

`build:holm` replaces `holm/web/` and writes `holm/api/main.js`. It ignores `.env`, selects the Holm backend through build aliases, and emits a production bundle without development source maps. Identity generation preserves the authored upstream favicons; messages saying they were kept are expected. The generated HTML must retain both the `root` and `context-menu` elements.

Set `HOLM_PUBLIC_URL` to the public HTTP(S) origin when building a deployment. This writes absolute Open Graph and Twitter image URLs pointing to the original TakeNote pencil artwork (`logo512.png`), rather than Holm’s generated social card. The title and description come from `holm.json`; the description matches the original TakeNote package. Without this variable the build remains portable and Holm supplies its generated image fallback. Rebuild with the new origin after changing the public hostname. This build option does not register a host route or change DNS.

Only `web/` is public. Do not copy `.env`, source maps, tests, dependency folders or credentials into it. Validation checks the package, not real authentication or storage behavior.

## Verify the installation

Use disposable content first:

1. Open the app URL. Confirm the TakeNote landing page loads and **Open notes** leads to the node's sign-in page when signed out.
2. Sign in using a configured provider. Create a note and category, favorite the note, and wait for the saved-at timestamp.
3. Refresh and confirm the content remains. Check the same account from another browser/profile.
4. Open note/category menus, then use the **bottom-left sidebar avatar → Your Sign-Ins** or **Sign out**. The original **Settings → Log out** control remains available too. Verify both sign-out entry points remove private content from the UI.
5. Use a different account and confirm it cannot see the first account's notes.
6. Edit from two tabs. A stale save should report a conflict and offer export instead of overwriting newer data.
7. Check JSON backup/import and Markdown/ZIP export before relying on the app for important notes.

An anonymous request to `https://your-app-host/api/me` should return 401; so should private note reads/writes while signed out. The real browser session is required to verify authenticated behavior. Automated fixture tests are not proof of production member isolation; see [VERIFICATION.md](VERIFICATION.md).

## Moving existing notes

There is no automatic upload of demo localStorage data and no automatic GitHub repository migration.

1. Export a JSON backup through the original TakeNote's **Settings → Data management**. Keep an untouched copy.
2. Sign into the intended Holm account and explicitly import that backup.
3. Verify the notes, categories and links before retiring the old installation.

Holm imports merge same-name categories, preserve unused IDs, remap conflicting IDs and links, and keep additional scratchpads as ordinary notes. Re-importing a backup may create copies; import is not an automatic synchronization connection. Markdown/ZIP export remains available independently of Holm.

## Maintaining the contributor-run preview

Future deployments of this fork’s preview target **https://mer-takenote.fazt.sh**, app ID `holm_app_9H9KSsItnoLC`, through the existing `zyt-space` peer. With the build/test prerequisites above and an authorized local peer, run:

```sh
npm run deploy:holm:preview
```

This explicit, manual command checks the host’s app ID, runs the Holm tests, rebuilds with the new public origin, generates identity assets, validates the package, runs the browser fixture suite, rechecks the target, then updates that same app. It refuses a missing or mismatched target rather than creating an empty replacement. Credentials stay in the local Holm peer store. It does not update the previous deployment or transfer its notes.

**A GitHub push does not automatically deploy.** No Holm deployment workflow is configured in GitHub Actions. This convenience command is only for the contributor-operated preview, not for upstream or other people’s installations; those use their own host/peer with the generic instructions below.

## Updates and release files

For a deployment made from a local folder, export important notes first, rebuild, generate identity and validate. Inspect the existing app before replacing its files:

```sh
holm @"$PEER" app info "$APP_HOST"
# Only for the same app/host you own and intend to update:
holm @"$PEER" app deploy ./holm --spec-v1 --host "$APP_HOST" --force
```

Keep the host and durable app ID. Deployment updates application files, not member-private DS records; changing to a different app ID does not migrate those records. Never use `--force` to take over a different app.

For a hostname change, ask the node operator to attach the new host to the **existing app ID** with `holm @<peer> host add <new-host> --app <existing-app-id>` before rebuilding/redeploying against the new host. Route management requires node-admin authority; deploying to an unused hostname by itself creates a separate app, not a migration. Verify the new host and sign in there before retiring the old route. Browser sessions are host-specific.

For Git-installed apps, follow Holm's current explicit-version installation/update guidance, retain the recorded identity, and verify the target before changes. Do not assume switching from a directory deployment to Git installation is an in-place data migration. Export backups before updating or changing providers.

The development branch intentionally ignores `holm/web/`, `holm/api/main.js`, `holm/holm.generated.json` and installed dependencies. Versioned release tags contain the built artifacts, identity record, original licence and dependency legal notices in a separate packaging commit. **Do not move published version tags:** Holm pins their checksums. Changed release bytes require a new version.

## Privacy, limits and recovery

Private APIs authenticate on the server and use only member-private DS storage. They do not use a client-supplied user ID to choose a namespace. Private note text is not cached in localStorage; editor preferences remain browser-local.

The node operator can access stored data: this is **not end-to-end encryption**. Deleting a note does not remove copies in operator backups. Analytics-script injection is disabled, but operational logs may still exist. Markdown can display external HTTPS images; those hosts receive the image requests.

| Limit            | Current behavior                                                         |
| ---------------- | ------------------------------------------------------------------------ |
| Workspace        | 512 KiB of encoded notes/categories JSON                                 |
| Individual note  | 128 KiB UTF-8 text                                                       |
| Counts           | Up to 1,000 notes and 200 categories, within the total limit             |
| Node/Space quota | Separate, shared with other apps; the operator may impose tighter limits |
| Preferences      | Browser-local, not synchronized                                          |
| Mobile           | Not validated; no mobile editor redesign                                 |

The workspace bound is an application design choice, not Holm's maximum storage capacity. Check the node's request limits and available quota. Limits are not a guarantee of stress-tested performance at every boundary.

- **Unsaved changes:** wait for the saved timestamp before closing. There is no durable offline write queue.
- **Failed load:** writes stay disabled; reload to retry. An error is not treated as an empty account.
- **Save/network/quota error:** edits remain in memory. Export a backup; resolve the problem and use **Sync** to retry.
- **Conflict or account change:** automatic writes pause. Export unsaved work before reloading/signing in, then reconcile explicitly. Reloading without a backup discards unsaved changes.
- **Invalid/oversized import:** the workspace is left unchanged and an error is shown.

Not included: realtime collaboration, automatic conflict merging, version history, automatic backups, unlimited storage or automatic GitHub migration.

## Troubleshooting and contributing

If the hostname does not resolve, HTTPS fails, or no sign-in method is available, check the node's DNS/TLS/provider setup with its operator. Do not work around those issues by disabling TLS verification or publishing a development login fixture.

For app errors, inspect the browser console and authorized app logs without sharing credentials or private notes. A missing `context-menu` mount element causes React errors when opening menus; use the supplied build script rather than a hand-written minimal HTML shell.

For code changes, read [CONTRIBUTING.md](../CONTRIBUTING.md), [ARCHITECTURE.md](ARCHITECTURE.md) and the [test instructions and known gaps](VERIFICATION.md). Keep unrelated dependency upgrades and refactors separate from this adapter.

When reporting a problem, say that you are using the Holm target, include the source commit or release tag, CLI/node versions and steps to reproduce, and redact private content and credentials. The adapter contributor offers to maintain the Holm-specific integration; the node operator remains responsible for hosting, sign-in providers, upgrades and backups. Adding this target does not ask the original maintainers to run a server or support someone else’s node.
