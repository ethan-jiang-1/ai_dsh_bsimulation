# Tasks

## 1. Red tests, shared skeletons, and destructive command declarations

- [x] 1.1 Write failing red tests first: `adopt` symlinked target parent / symlinked source in `tests/cli/adopt.e2e.mjs`, `pack --out` and `export` symlinked target parent in `tests/cli/commands.spec.mjs` and `tests/cli/export.e2e.mjs`, missing-target ambient-env refusal across all 5 destructive commands in `tests/cli/commands-errors.e2e.mjs`, and `destructive: true` enforcement in `tests/checks/gates/document-only.test.mjs`
- [x] 1.2 Create `case-ops.mjs` under `packages/bizsim-pack/src/lib/` (`withCaseMove`, `withStagedCaseDir`, `withExternalCaseOutput`, `transferCaseIdentity`), register it in `CASE_IO_KERNEL_FILES` in `checks/gates/document-only.mjs`, and migrate `case-archive.mjs`, `case-export.mjs`, `case-adopt.mjs`, and `commands/{adopt,migrate,pack}.mjs` onto the skeletons while removing redundant `no-raw-case-fs` allow comments
- [x] 1.3 Declare `destructive: true` on `clean`, `uninstall`, `archive`, `restore`, and `purge`; require `destructive: true` on `DESTRUCTIVE_COMMANDS` in `checks/gates/document-only.mjs`; append the 5-item surface-triggered adversarial check list to `_backlog/methods/bug-fix.md`
- [x] 1.4 Add wiring mutants for `withCaseMove`, `withExternalCaseOutput`, `transferCaseIdentity`, and `destructive: true` enforcement in `checks/mutants/run.mjs`; sync `checks/test/suite-census.json` and run `pnpm export-dist`

## 2. Sighting & verification

- [x] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree, and exercise `bsim archive`/`restore`/`adopt`/`pack --out`/`clean`
- [x] 2.2 Falsifier: remove `destructive: true` from `clean.mjs` or drop `assertOutputOutsideCase` from `withExternalCaseOutput`; verify `document-only` / tests fail red, then restore

## Delivery Record

- 外部行为: unify case lifecycle moves (`withCaseMove` + `withStagedCaseDir`), external artifact outputs (`withExternalCaseOutput`), and case identity transfer (`transferCaseIdentity`) inside `packages/bizsim-pack/src/lib/case-ops.mjs`; enforce and declare `destructive: true` across `clean`, `uninstall`, `archive`, `restore`, and `purge`; append `## Surface-triggered adversarial review` to `_backlog/methods/bug-fix.md`.
- 影响面: `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `packages/bizsim-pack/scripts/bsim/commands/pack.mjs`, `packages/bizsim-pack/scripts/bsim/commands/clean.mjs`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`, `packages/bizsim-pack/scripts/bsim/commands/archive.mjs`, `checks/gates/document-only.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_backlog/methods/bug-fix.md`, `tests/cli/adopt.e2e.mjs`, `tests/cli/commands.spec.mjs`, `tests/cli/export.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`, `tests/checks/gates/document-only.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: clean-tree (`5abcb39b`) `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm verify` (21/21 gates PASS incl. `pack-artifact` + `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test` (185 files, 1642/1642 PASS), `pnpm test:mutants` (27/27 KILLED, `M1`-`M27`), `pnpm openspec:check` (PASS), `checkDocumentOnly` (0 errors)
- 证据坐标: `tests/cli/adopt.e2e.mjs`, `tests/cli/archive.e2e.mjs`, `tests/cli/export.e2e.mjs`, `tests/cli/commands.spec.mjs`, `tests/cli/commands-errors.e2e.mjs`, `tests/lib/case/case-export.spec.mjs`, `tests/checks/gates/document-only.test.mjs`, `checks/mutants/run.mjs#M24-M27`, `runtime/reports/verify/2026-11-23T05-25-38-494Z.json`
- 先红检查: all 5 new regression tests failed red against pre-fix code before Step 1.2/1.3 edits; reversible falsifier removing `destructive: true` from `clean.mjs` failed `checkDocumentOnly` (`[no-ambient-default-in-destructive-cli]`) before restore
- 未执行的检查: none (all deterministic gates, suites, and mutants ran green on clean tree at `5abcb39b`)

## Deviation Register

- none: implementing within the planned scope of Change 2/3
