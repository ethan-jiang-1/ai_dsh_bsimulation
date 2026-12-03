# Proposal: upgrade-migration-and-smoke-integrity

## Why

Seven upgrade, migration, legacy compatibility, and pre-release smoke defects (`BUG-361`, `BUG-362`, `BUG-363`, `BUG-364`, `BUG-365`, `BUG-366`, `BUG-367`, Family F7) break the `run/lifecycle` + `platform/distribution` + `platform/deployment` cross-version upgrade chain:
1. `checks/release/upgrade-smoke.mjs` fails on HEAD because it passes `.ts` to `--dsh` and passes a non-`runs/` target to `migrate-case` (`BUG-361`).
2. Run-local `bin/bsim.mjs` checks only `state.created_with` and ignores `state.pack_accept.version`, exiting 127 after an in-place upgrade + `accept-pack` (`BUG-362`).
3. `migrate-case` crashes on unversioned legacy cases (`transferCaseIdentity` passes `run_schema_version: undefined` into `validateState`, and `writeRunRecord` stamps `'undefined'` in `RUN_RECORD.md`) (`BUG-363`).
4. `structure.mjs` fails pre-v11 (schema 10) cases that omit `- language:` in `CURRENT.md` even though `language` was introduced in schema v11 (`BUG-364`).
5. `doctor --data` omits `--profile <name>` in its `dsh plugin remove` hint (`BUG-365`).
6. `migrate-case` copies transient `.bsim.lock.reclaim` / `.bsim.lock.*` files and retains stale pack manuals and old `bin/bsim*` resolvers (`BUG-366`).
7. `describeManualDrift` leaks the checkout-relative repo path `packages/bizsim-pack/scaffold` to end-user stderr (`BUG-367`).

## 可观察断言

- 入口: `checks/release/upgrade-smoke.mjs`, `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`
- 看到:
  - `node checks/release/upgrade-smoke.mjs` passes end-to-end on HEAD (`0.0.9 -> current`, `doctor`, `accept-pack`, `migrate-case`, `status` with zero manual drift, `init`).
  - Run-local `./bin/bsim --which` / `status` resolves the installed pack matching `state.pack_accept.version` after an in-place upgrade without requiring `BSIM_PACK`.
  - `bsim migrate-case` migrates an unversioned legacy case cleanly without crashing, omits `run_schema_version` from `state.json`, records `legacy` in `RUN_RECORD.md`, and passes `--gate record`.
  - `checkStructure` allows pre-v11 (`run_schema_version < 11`) cases without `state.language` to omit `- language:` in `CURRENT.md`, while continuing to enforce `- language:` on v11+ cases or whenever `state.language` is recorded.
  - `bsim doctor --data` emits `dsh plugin --profile <profile> remove dsh-bizsim-pack` for both default and custom profiles.
  - `bsim migrate-case` filters transient lock reclaim files (`isTransientLockName`) and refreshes `MANUAL_FILES`, `reference/*` (when `reference/PHASES.md` exists), and `bin/bsim{,.mjs,.cmd}` so `bsim status` emits zero manual-drift warnings.
  - `describeManualDrift` never leaks `packages/bizsim-pack/scaffold` and instead points operators to the installed pack's `scaffold/` manual or `migrate-case`.
- 反例: `migrate-case` never mutates source cases; `structure.mjs` still rejects missing `- language:` on v11+ runs; `bin/bsim.mjs` still fails closed with exit 127 when neither `pack_accept.version` nor `created_with` is installed.

## What Changes

- `checks/release/upgrade-smoke.mjs`: construct a temporary `.mjs` wrapper around `vendor/dsh/apps/cli/src/bin.ts` when `DSH_BIN` is unset, migrate into `path.join(workspace, 'runs', 'case-migrated')`, and assert `bsim status` on the migrated case emits no manual-drift warning (`BUG-361`).
- `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`: resolve installed packs against `[state.pack_accept?.version, created_with version]` in priority order (`BUG-362`).
- `packages/bizsim-pack/src/lib/case-ops.mjs` & `packages/bizsim-pack/src/lib/init.mjs`: keep unversioned legacy `state.run_schema_version` omitted rather than `undefined` in `transferCaseIdentity`, stamp `'legacy'` in `writeRunRecord` when `!Number.isInteger(state.run_schema_version)`, export `writeRunCli`, and add optional `skipNamesMatch` to `copyCaseTree` (`BUG-363`, `BUG-366`).
- `packages/bizsim-pack/src/lib/gates/structure.mjs`: permit omitted `- language:` in `CURRENT.md` strictly when `state.run_schema_version < 11 && state.language === undefined` (`BUG-364`).
- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`: include `--profile ${profile}` in `profile` and `pack` delete hints (`BUG-365`).
- `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`: pass `skipNamesMatch: isTransientLockName` to `copyCaseTree`, refresh `MANUAL_FILES`, `reference/*` (if `reference/PHASES.md` exists), and `bin/bsim{,.mjs,.cmd}` (`BUG-366`).
- `packages/bizsim-pack/src/lib/manual.mjs`: export `MANUAL_FILES` as single source of truth and remove `packages/bizsim-pack/scaffold` from `describeManualDrift` (`BUG-366`, `BUG-367`).
- 明确不做: No spec delta, no edits to `vendor/dsh/`, no decision on `2026-12-03-local-tarball-upgrade-deleted-tarball-contract` (held for user decision), and no `BUG-345` edits.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/release/upgrade-smoke.mjs`, `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`
- Tests: `tests/checks/release/install-literals.test.mjs`, `tests/cli/resolver.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/lib/case/compat.e2e.mjs`, `tests/lib/case/portability.e2e.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Preserves v7..v11 schema compatibility, unversioned legacy case readability (`checkRecord` recognizes `'legacy'`), and source-immutability of `migrate-case`.
- Acceptance: 7/7 new regressions RED before fix and GREEN after; real `node checks/release/upgrade-smoke.mjs` PASS; 7/7 `pnpm backlog:prove-red` PASS; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-362-bin-bsim-ignores-pack-accept-after-upgrade`
- change_count: 1
- this_change: none
- carried_issues: `BUG-361-release-upgrade-smoke-broken-dsh-and-migrate-target`, `BUG-363-migrate-case-crashes-on-unversioned-legacy-case`, `BUG-364-structure-gate-fails-pre-v11-cases-missing-language-compass`, `BUG-365-doctor-data-omits-profile-in-plugin-remove-command`, `BUG-366-migrate-case-copies-lock-reclaim-and-stale-manuals`, `BUG-367-manual-drift-warning-leaks-repo-checkout-path`
- why_this_many: All 7 cards belong to Cluster C8 / Family F7 (cross-version upgrade, `accept-pack`, `migrate-case`, pre-v11 compat, doctor uninstall hints, and `upgrade-smoke` end-to-end verification).
- not_split_because: Fixing all 7 F7 defects in one contract-scoped change lets `node checks/release/upgrade-smoke.mjs` verify the full `0.0.9 -> current` upgrade + `accept-pack` + `migrate-case` + `status` chain in one pass while keeping every bug's regression test and reverse patch cleanly disjoint.
- landing_order: 1/1

## Change Focus

- primary owner: `checks/release/upgrade-smoke.mjs`, `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`
- seam: distribution
- bounded question: Restore end-to-end cross-version upgrade, `accept-pack`, `migrate-case`, pre-v11 structure compatibility, doctor uninstall hints, and pre-release `upgrade-smoke` without leaking checkout paths or transient lock files.
- adjacent contracts: `platform/distribution::The release artifact is reproducible, data-free, and single-owned`, `platform/deployment::Host setup, uninstall, and doctor keep the profile and runtime clean`
- evidence seam: `tests/checks/release/install-literals.test.mjs`, `tests/cli/resolver.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/lib/case/compat.e2e.mjs`, `tests/lib/case/portability.e2e.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/release/upgrade-smoke.mjs`
- not in scope: `2026-12-03-local-tarball-upgrade-deleted-tarball-contract` (open design issue) and `BUG-345` (`review: user`).
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`
- discovery entry: `checks/release/upgrade-smoke.mjs`, `tests/lib/case/compat.e2e.mjs`, `tests/cli/resolver.e2e.mjs`
- earliest capture layer: `tests/checks/release/install-literals.test.mjs`, `tests/cli/resolver.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/lib/case/compat.e2e.mjs`, `tests/lib/case/portability.e2e.mjs`, `tests/lib/gates/gates.spec.mjs`
