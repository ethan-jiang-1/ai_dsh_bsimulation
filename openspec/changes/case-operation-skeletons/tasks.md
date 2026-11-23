# Tasks

## 1. Red tests, shared skeletons, and destructive command declarations

- [ ] 1.1 Write failing red tests first: `adopt` symlinked target parent / symlinked source in `tests/cli/adopt.e2e.mjs`, `pack --out` and `export` symlinked target parent in `tests/cli/commands.spec.mjs` and `tests/cli/export.e2e.mjs`, missing-target ambient-env refusal across all 5 destructive commands in `tests/cli/commands-errors.e2e.mjs`, and `destructive: true` enforcement in `tests/checks/gates/document-only.test.mjs`
- [ ] 1.2 Create `case-ops.mjs` under `packages/bizsim-pack/src/lib/` (`withCaseMove`, `withStagedCaseDir`, `withExternalCaseOutput`, `transferCaseIdentity`), register it in `CASE_IO_KERNEL_FILES` in `checks/gates/document-only.mjs`, and migrate `case-archive.mjs`, `case-export.mjs`, `case-adopt.mjs`, and `commands/{adopt,migrate,pack}.mjs` onto the skeletons while removing redundant `no-raw-case-fs` allow comments
- [ ] 1.3 Declare `destructive: true` on `clean`, `uninstall`, `archive`, `restore`, and `purge`; require `destructive: true` on `DESTRUCTIVE_COMMANDS` in `checks/gates/document-only.mjs`; append the 5-item surface-triggered adversarial check list to `_backlog/methods/bug-fix.md`
- [ ] 1.4 Add wiring mutants for `withCaseMove`, `withExternalCaseOutput`, `transferCaseIdentity`, and `destructive: true` enforcement in `checks/mutants/run.mjs`; sync `checks/test/suite-census.json` and run `pnpm export-dist`

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree, and exercise `bsim archive`/`restore`/`adopt`/`pack --out`/`clean`
- [ ] 2.2 Falsifier: remove `destructive: true` from `clean.mjs` or drop `assertOutputOutsideCase` from `withExternalCaseOutput`; verify `document-only` / tests fail red, then restore

## Delivery Record

- 外部行为: planned — unify case lifecycle moves (`withCaseMove`), external outputs (`withExternalCaseOutput`), and identity transfer (`transferCaseIdentity`) in `case-ops.mjs`, declare `destructive: true` on all five destructive CLI commands, and add the surface-triggered adversarial checklist to `_backlog/methods/bug-fix.md`.
- 影响面: `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-adopt.mjs`, `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `packages/bizsim-pack/scripts/bsim/commands/pack.mjs`, `packages/bizsim-pack/scripts/bsim/commands/clean.mjs`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`, `packages/bizsim-pack/scripts/bsim/commands/archive.mjs`, `checks/gates/document-only.mjs`, `_backlog/methods/bug-fix.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not run
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (pending apply)

## Deviation Register

- none: implementing within the planned scope of Change 2/3
