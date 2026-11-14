# Tasks

## 1. Case target

- [x] 1.1 Red: `tests/cli/export.e2e.mjs` :: `import refuses the run-set root as a case target`
- [x] 1.2 Add `assertCaseTarget`; use it in import/migrate/restore

## 2. Publish identity

- [x] 2.1 Red: `tests/lib/gates/publish.spec.mjs` :: `a presented FINAL from a different case root does not publish this run`
- [x] 2.2 Accept the current path/realpath or a recorded migration source; remove the basename suffix
- [x] 2.3 Write `logs/migration.json` from `migrate-case`

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red` for BUG-073 and BUG-074; record RED/GREEN
- [x] 3.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: import/migrate/restore refuse `<workspace>/runs` as a case target; publish refuses a presented FINAL from another case with the same basename, while a real current or recorded-migration FINAL still publishes.
- 影响面: `src/lib/paths.mjs`, `src/lib/case-export.mjs`, `scripts/bsim/commands/migrate.mjs`, `src/lib/case-archive.mjs`, `src/lib/publish.mjs`, `tests/cli/export.e2e.mjs`, `tests/lib/gates/publish.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests (RED before the fix); `pnpm backlog:prove-red` for BUG-073/074 (RED then GREEN); `pnpm test:spec`; `pnpm test`; `pnpm verify:fast`
- 证据坐标: the two named tests; prove-red outputs
- 先红检查: both tests failed before the target/identity changes; each reverse patch re-ran through prove-red and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- none: no deviation
