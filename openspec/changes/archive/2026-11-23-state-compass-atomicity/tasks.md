# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `mutateState does not commit state.json when deriving CURRENT.md fails` in `tests/lib/run/state.e2e.mjs` and observe RED
- [x] 1.2 Update `mutateState` in `packages/bizsim-pack/src/lib/state.mjs` to validate, derive `CURRENT.md`, and commit both via `writeTransaction`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-239-mutate-state-commits-before-current-fails` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `mutateState` (`bsim advance` / `bsim decide` state writer) with escaping symlink `frame/GOAL.md`
- [x] 2.2 Falsifier: reverse patch in `BUG-239` causes `state.e2e.mjs` regression to fail

## Delivery Record

- 外部行为: `mutateState` 在 `deriveCompass` 或 `CURRENT.md` 写入失败时不再把变更提前写入 `state.json`，确保 `state.json` 与 `CURRENT.md` 同进退。
- 影响面: `packages/bizsim-pack/src/lib/state.mjs`, `tests/lib/run/state.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-239-mutate-state-commits-before-current-fails.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/state.e2e.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-239-mutate-state-commits-before-current-fails`
- 证据坐标: `tests/lib/run/state.e2e.mjs :: mutateState does not commit state.json when deriving CURRENT.md fails`
- 先红检查: 修复前回归用例失败 (`'framed' !== 'intake'`)；修复后通过
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 1 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-239` in `state.mjs`
