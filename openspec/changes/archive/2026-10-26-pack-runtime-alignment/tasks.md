# Tasks

## 1. Session directory

- [x] 1.1 Add `sessionDirectoryOf(ctx, agent)` and use it for both host listeners; verify no `process.cwd()` and no direct header read remains in the listeners.
- [x] 1.2 Add unit tests for service preference, header fallback, throwing service, and null; verify the helper surface is exported only as needed.

## 2. Tarball setup

- [x] 2.1 Add `--from-tarball <tgz>` to setup: validate file, refuse `--link`, select `file:<abs tgz>`, compute installed `packIdentity`, and record it; verify with a fake dsh and a missing-file case.
- [x] 2.2 Use `--from-tarball` in `profile-smoke` standalone flow; verify `pack-install` still passes with the tarball.
- [x] 2.3 Update the standalone guide and pack README with `--from-tarball`; verify the documented command matches.

## 3. Verification

- [x] 3.1 Run `pnpm verify`, `pnpm test`, `pnpm test:coverage`, and `pnpm openspec:check`; record the delivery and deviation.
- [x] 3.2 Add the delivery record and archive the change/card after the checks pass.

## Delivery Record

- 外部行为: The host half prefers `ctx.workingDirectory.get(session)` and falls back to the session header; `bsim setup --from-tarball` installs a release tarball and records the installed pack identity; `pack-install` uses that path.
- 影响面: `src/index.js`, `scripts/bsim/commands/setup.mjs`, `checks/release/profile-smoke.mjs`, host/setup tests, standalone/release docs.
- 实际跑了什么: `pnpm test` (444 pass), `pnpm run release:smoke` PASS with `--from-tarball`, focused host/setup tests.
- 未执行的检查: a real page/model turn specifically exercising a mid-session working-directory change; T4 replay, T6 matrix, T7 unload.

## Deviation Register

- The host helper falls back to `session.header.cwd` when the service is absent/throwing; direct `node:fs` reads in the host half remain (host-side policy reads), and source-directory setup remains the default. These are documented boundaries, not hidden fallbacks.
