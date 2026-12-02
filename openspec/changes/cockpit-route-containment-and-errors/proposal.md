# Proposal: cockpit-route-containment-and-errors

## Why

Four cockpit HTTP route containment and error-boundary defects (`BUG-379`, `BUG-380`, `BUG-381`, `BUG-383`, Family F5) violate the fail-closed route boundary contract across `/bizsim/session/enter`, `/bizsim/run-settings`, `/bizsim/cases/new`, `/bizsim/projection`, and `/bizsim/final`:
- `BUG-379`: `POST /bizsim/session/enter` binds archived (`.archive/*`), nested (`runs/sub/*`), and `cwd-is-run` legacy sessions, and `mode="retire"` accepts relative `workspace` paths resolved against host `process.cwd()`.
- `BUG-380`: `POST /bizsim/run-settings` (`writeRunSettings`) skips pre-write `lstat` checks and overwrites symlinked or non-regular `_run-settings.json` entries (and fails with unmapped 400 on unreadable `runs/`).
- `BUG-381`: `/bizsim/projection`, `/bizsim/final`, and `GET /bizsim/run-settings` allow `ELOOP` (symlink cycles), `ENAMETOOLONG`, and `EACCES` to escape `isDirectoryPath`, `isRenderableRun`, `runsIn`, `runSetRefusal`, and `isDshDefaultWorkspace`, producing uncaught empty HTTP 400 responses on live DSH hosts.
- `BUG-383`: `GET/POST /bizsim/run-settings` and `POST /bizsim/cases/new` accept relative `workspace` paths (using host `process.cwd()`), and `POST /bizsim/run-settings` writes `runs/_run-settings.json` into the hidden DSH generic `default-workspace` that `GET` immediately masks as `dsh-default-workspace`.

## 可观察断言

- 入口: `POST /bizsim/session/enter`, `GET/POST /bizsim/run-settings`, `POST /bizsim/cases/new`, `GET /bizsim/projection`, `GET /bizsim/final`
- 看到:
  - `session/enter` refuses `.archive/*`, nested `runs/sub/*`, `cwd-is-run` legacy sessions, and relative `workspace` on `mode="retire"` with 400 without calling `workingDirectory.set` or archiving sessions; direct `<workspace>/runs/<case>` binds still succeed with 200.
  - `POST /bizsim/run-settings` refuses symlinked, directory/non-regular, or un-`lstat`-able `_run-settings.json` with `500 settings-unreadable` leaving disk unchanged, while preserving explicit-save repair of corrupt regular JSON files (`2026-11-22-read-failure-attribution`).
  - `/bizsim/projection`, `/bizsim/final`, and `GET /bizsim/run-settings` return structured JSON errors (`404 not-a-run` or `400`) on `ELOOP` cycles, `ENAMETOOLONG`, and `EACCES` (including `chmod 000` `<ws>/runs`) without uncaught throws.
  - `GET/POST /bizsim/run-settings` and `POST /bizsim/cases/new` refuse relative `workspace` paths with 400; `POST /bizsim/run-settings` refuses DSH generic `default-workspace` with `400 dsh-default-workspace` without creating `runs/_run-settings.json`.
- 反例: Reverting any of the 4 route/helper guards breaks its dedicated regression test in `tests/lib/cockpit/routes-adversarial.spec.mjs`.

## What Changes

- Restrict `packages/bizsim-pack/src/host/workspace.mjs::runInsideWorkspace` to direct non-dot, non-underscore children of `<workspace>/runs/`; refuse `isRunDir(workspace)` (`legacy-cwd-is-run`) and non-absolute `workspace` on `mode="retire"` in `enterSession`; handle `EACCES`/`EPERM`/`ELOOP`/`ENAMETOOLONG` in `runsIn` (`BUG-379`, `BUG-381`).
- Fail closed via pre-write `lstatOrNull` in `packages/bizsim-pack/src/lib/run-settings.mjs::writeRunSettings` on symlink, non-regular, or unreadable `_run-settings.json` while preserving explicit-save repair of corrupt regular JSON (`2026-11-22-read-failure-attribution`), and map `settings-unreadable` to HTTP 500 in `routes.mjs` (`BUG-380`).
- Handle `ELOOP`, `ENAMETOOLONG`, `EACCES`, `EPERM` in `packages/bizsim-pack/src/lib/workspace.mjs::isDirectoryPath`, `isArtifactReadError` in `packages/bizsim-pack/src/lib/read.mjs::isRenderableRun`, and guard `runSetRefusal`/`isDshDefaultWorkspace` in `packages/bizsim-pack/src/cockpit/routes.mjs` (`BUG-381`).
- Require `path.isAbsolute` on `workspace` in `packages/bizsim-pack/src/cockpit/routes.mjs::workspaceOfRequest` and `packages/bizsim-pack/src/cockpit/new-case.mjs::createCase`, and refuse `POST /bizsim/run-settings` on `isDshDefaultWorkspace` with `400 dsh-default-workspace` (`BUG-383`).
- Add 4 dedicated regression tests in `tests/lib/cockpit/routes-adversarial.spec.mjs`, align two stale assertions in `tests/lib/cockpit/cockpit-cases.e2e.mjs` (`status` key from `BUG-373`) and `tests/contracts/defensive-coverage.spec.mjs` (`not_ready` degradation from `BUG-382`), and refresh `checks/test/suite-census.json`.
- 明确不做：No edits to `vendor/dsh`, no changes to cross-home read root-set policy (tracked in `_backlog/issues/2026-12-02-cockpit-route-run-root-set-contract.md`), and no changes to projection partial degradation (closed in `cockpit-projection-symlink-degradation`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`
- Tests: `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Valid absolute workspaces, direct-child `<workspace>/runs/<case>` bindings, and valid `_run-settings.json` reads/writes are unaffected.
- Acceptance: All 4 new regressions RED before fix and GREEN after; all 4 cards pass `pnpm backlog:prove-red`; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-379-session-enter-binds-archived-nested-and-legacy-cwd-runs`
- change_count: 1
- this_change: none
- carried_issues: `BUG-380-run-settings-post-overwrites-symlink-and-unreadable-file`, `BUG-381-cockpit-routes-uncaught-eloop-enametoolong-eacces-empty-400`, `BUG-383-run-settings-and-cases-new-accept-relative-ws-and-default-ws-post`
- why_this_many: All 4 cards belong to Family F5 (cockpit HTTP route containment, absolute-path enforcement, and fail-closed error handling) sharing `routes.mjs`, `host/workspace.mjs`, `lib/workspace.mjs`, and `lib/read.mjs`.
- not_split_because: Fixing all 4 route-boundary guards together guarantees symmetric GET/POST and bind/retire/read containment across every `/bizsim/*` endpoint without cross-route drift.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/lib/read.mjs`
- seam: protocol
- bounded question: Enforce direct-child run containment, absolute workspace paths, fail-closed settings writes, and structured JSON errors on filesystem boundary failures across all `/bizsim/*` routes.
- adjacent contracts: `cockpit/projection::Run settings validate, serialize, persist per workspace, and resolve to posture`, `cockpit/projection::Default BizSim workspace supports settings while generic default workspace offers one-click switch`, `cockpit/projection::Single host projection store stays read-only and race-safe`
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.mjs`
- not in scope: Projection partial degradation (already closed in `cockpit-projection-symlink-degradation`), cross-home root-set policy (`2026-12-02-cockpit-route-run-root-set-contract`)
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.mjs`
- discovery entry: `/bizsim/session/enter`, `/bizsim/run-settings`, `/bizsim/cases/new`, `/bizsim/projection`, `/bizsim/final`
- earliest capture layer: `tests/lib/cockpit/routes-adversarial.spec.mjs`
