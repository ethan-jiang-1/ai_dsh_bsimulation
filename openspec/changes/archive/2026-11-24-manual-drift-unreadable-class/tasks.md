# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing` in `tests/lib/run/run.spec.mjs` and observe RED
- [x] 1.2 Migrate `manualDrift` in `packages/bizsim-pack/src/lib/manual.mjs` to `readTextResult`
- [x] 1.3 Update `checks/test/suite-census.json`, run `pnpm backlog:prove-red BUG-242-manual-drift-reports-unreadable-as-missing`, re-cut `0.5.6`, and complete independent review

## 2. Sighting

- [x] 2.1 Real entry: `manualDrift` and `describeManualDrift` on `chmod 0000` (`AGENTS.md`) and `EISDIR` (`reference/PHASES.md`)
- [x] 2.2 Falsifier: reverse patch in `BUG-242` causes `tests/lib/run/run.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `manualDrift` 与 `describeManualDrift` 将 `EACCES`、`EISDIR`、越界 symlink 手册文件归入 `unreadable` 而非 `missing`，且在 `reference/PHASES.md` 不可读时不跳过 `reference/*` 检查
- 影响面: `packages/bizsim-pack/src/lib/manual.mjs`, `tests/lib/run/run.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/run.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/gates.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-242-manual-drift-reports-unreadable-as-missing`
- 证据坐标: `tests/lib/run/run.spec.mjs` :: `manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing`
- 先红检查: `node --test --test-name-pattern="manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing" tests/lib/run/run.spec.mjs` -> FAIL (`EACCES manual must be unreadable`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-242` in `packages/bizsim-pack/src/lib/manual.mjs`
