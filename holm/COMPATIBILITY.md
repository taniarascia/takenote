# Original TakeNote compatibility comparison

Date: 2026-11-30. This is a comparison of the original deployment path, not a claim that all release gates are green.

## Scope and method

- Upstream: `e0eddbb9a21ae4cf4c4c7c183f29cfd666e08331`, still the remote `master` when checked.
- Adapter: `e41e812ad6b6461aa1f944856817901f7d8d6b4d`, followed by the local adapter-only lint cleanup described below.
- Environment: macOS arm64, Node 22.23.4, npm 10.9.9.
- Separate `git archive` snapshots were created in `/tmp/takenote-compat.ApPv02/{upstream,adapter}`. Their `.env` files contain only `CLIENT_ID=compatibility-test` and `DEMO=true`, not real credentials.
- Both snapshots used the same installed root dependency tree via a symlink. That tree was previously extracted with lifecycle scripts disabled. This comparison is **not a fresh, full installation test**.
- Production-build attempts wrote only into the disposable snapshots. The existing local demo preview, working checkout, user browser profiles and deployed Holm app were not replaced by these attempts.

## Results

| Check | Unchanged upstream | Adapter | Interpretation |
| --- | --- | --- | --- |
| `CI=true npm test -- --runInBand` | 101 passed / 23 suites | 103 passed / 24 suites | All original unit/component tests still pass; adapter has two additional sidebar tests |
| `npm run eslint` | Pass | Pass | Existing command retained, but its shell glob misses some nested source files; see full-source lint below |
| Explicit full-source ESLint | One pre-existing formatting error | Initially four additional errors and one warning; after cleanup, exactly the same single error as upstream | Introduced lint issues corrected; unrelated upstream formatting left untouched |
| `tsc --noEmit --pretty false` | 33 missing `JQuery` declaration errors | Identical 33 errors | Existing dependency-declaration problem; not a clean full typecheck |
| Same typecheck with `--skipLibCheck` | Pass | Pass, including after cleanup | Useful source-level check only; skipping declaration checks is not a fix or a substitute for the original build |
| Original `npm run build` | OpenSSL/Webpack failure; no `dist/index.html` | Same failure; no `dist/index.html` | Both blocked by this machine's Node/toolchain combination |
| Original `npm run test:e2e` | Cypress 5.4.0 executable missing | Same executable missing | Neither upstream Cypress suite ran |
| Original Docker build/runtime | Not run | Not run | No Docker/Podman runtime is installed |
| Original demo browser smoke | Earlier baseline in `BASELINE.md` | Passed again after cleanup using the existing compatibility runner | Qualified check, not the standard production build or Cypress suite |
| Real GitHub OAuth/private-repository mode | Not run | Not run | No test OAuth application/credentials configured |

### Important failure details

The old Webpack CLI printed `error:0308010C:digital envelope routines::unsupported` yet returned exit code **0** on both snapshots. Neither produced `dist/index.html`. These are **failed builds**, not successful commands. Future CI must inspect compilation results and expected artifacts, not trust that exit code alone.

Loading `node-sass` 4.14.1 also reports unsupported macOS arm64 / Node ABI 127. Upstream's Dockerfile and Travis configuration target Node 12. The probe `arch -x86_64 /usr/bin/true` fails with `Bad CPU type in executable`, so running the old Intel Mac toolchain through Rosetta is not currently available either. No system software was installed or upgraded during this audit.

The full typecheck's 33 diagnostics all originate in `@types/testing-library__cypress/index.d.ts`, reporting missing `JQuery`. The snapshot logs are identical. No `skipLibCheck` setting was added to the repository.

The remaining full-source lint error is the original `prettier/prettier` diagnostic at `src/client/containers/NoteList.tsx:29`. That file was not reformatted.

## Adapter-only cleanup

The explicit command below checks nested files that the existing npm lint script does not reliably cover:

```sh
./node_modules/.bin/eslint 'src/**/*.{ts,tsx}'
```

It found introduced import-group spacing errors in `LandingPage.tsx` and `App.tsx`, an unescaped JSX apostrophe in the Holm landing copy, and a missing blank line before an early return in the Holm import branch of `SettingsModal.tsx`.

Only those introduced issues were corrected. The apostrophe still renders identically; no UI behavior, dependency version, build configuration or original backend logic was changed. Targeted ESLint and Prettier checks now pass. After cleanup, full-source lint matches upstream exactly: one existing error, no warnings.

Follow-up checks passed:

- 103 Jest tests / 24 suites.
- 41 Holm adapter tests.
- Holm production build, identity generation and validation (zero validation warnings).
- Expanded Holm fixture browser suite, including both context menus.
- Original demo smoke: note/category creation and explicit sync, reload persistence, Markdown preview, favorites and ZIP download; no uncaught browser errors.

The demo smoke still uses the temporary Dart Sass/PostCSS/OpenSSL compatibility runner described in `BASELINE.md`; it is not evidence that the unmodified standard build works on Node 22. The Holm browser suite still uses fake local identities/storage. User-reported real-account acceptance is recorded separately in `VERIFICATION.md`.

## Preservation checks

Compared the two snapshots and confirmed that all existing npm script values, root dependency/devDependency versions and the following files remain unchanged:

- `package-lock.json`, `Dockerfile`, `.dockerignore`, `.travis.yml`, root `README.md`, `tsconfig.json`.
- Original Webpack, Jest and Cypress configuration files.
- `src/client/api/index.ts` and `src/client/sagas/index.ts`, which retain the original demo/GitHub storage and authentication behavior.

The only added npm scripts are the separate Holm commands. File preservation plus passing tests is useful evidence, but does not establish untested Docker or authenticated GitHub operation.

## Remaining compatible-environment checks

**Deferred by user request:** do not set up a legacy Linux/Docker environment or a GitHub Actions compatibility workflow for the current task. These checks remain unverified, not passed. The user will discuss findings with Jikku. The following is a reproduction plan if this work is resumed later.

A disposable Linux x86_64 runner would be suitable. GitHub Actions is enabled on the fork, but no workflow was added, pushed or run in this audit. Publishing a test-only workflow/branch requires separate confirmation; the existing CLI OAuth scopes may also need workflow-file authorization.

For both the unchanged upstream commit and adapter source, independently:

1. Use a Node 12-compatible environment and run the full locked `npm ci`, including native/Cypress install scripts. Do not upgrade dependencies or disable TLS verification to make installation pass.
2. Run the original Jest and typechecking commands, retaining complete logs.
3. Run the original production build; require successful compilation, `dist/index.html` and its referenced assets. Test both default demo and GitHub-mode build selection without real secrets.
4. Start the original demo in the isolated environment and execute the existing Cypress suite unchanged.
5. Build the **unchanged** original Dockerfile and, if it builds, smoke-test the image on loopback. The Dockerfile uses `npm ci --only-production` before a build requiring development tools; this is an existing concern from inspection, not an observed Docker execution result.
6. Compare failures against upstream before attributing them to the adapter. Do not silently fix upstream's Dockerfile, dependency declarations or CI as part of the optional adapter.

An available candidate test image is `cypress/base:12.18.3`, Linux amd64 digest `sha256:81b8d9a8fc65c021e27852ca34196c745e7c0d24e56c63b211546179d3f7189a` (registry metadata checked; image not pulled or executed). Old Node must remain confined to the disposable test environment, not deployed as an internet-facing server.

GitHub's upstream commit API returned a combined status of `pending` with **zero status contexts and zero check runs**. Therefore this audit cannot claim upstream CI is green.

## Evidence and publication status

Temporary logs are in `/tmp/takenote-compat.ApPv02/`:

- `upstream-{unit,typecheck,build,e2e,lint}.log` and matching `adapter-*` logs.
- `upstream-full-lint.json`, `adapter-full-lint.json`, `adapter-full-lint-after.json`.
- Source-only typecheck logs and the post-cleanup Jest, adapter, demo-smoke, Holm-browser and validation logs.

These logs may disappear when temporary files are cleaned. This document retains the results and limitations. No commit, push, workflow run, deployment or release was performed as part of this compatibility audit.

**Conclusion:** the checked original behavior remains working, and the local build/typecheck/Cypress blockers also reproduce on unchanged upstream. Full original production/Docker/Cypress compatibility is still unverified; release completion must not be inferred from these qualified checks.
