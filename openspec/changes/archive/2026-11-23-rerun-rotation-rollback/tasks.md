# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `rerun leaves all iteration directories intact when history target already collides` in `tests/lib/run/failure-rerun.e2e.mjs` and observe RED
- [x] 1.2 Add `history/iter-<old>` collision preflight and reverse rollback in `packages/bizsim-pack/src/lib/write.mjs#rotateRunIterationDirs`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-235-rerun-partial-rotation-on-collision` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `bsim rerun <runDir>` when `history/iter-0/panel` already exists
- [x] 2.2 Falsifier: reverse patch in `BUG-235` causes `failure-rerun.e2e.mjs` regression to fail

## Delivery Record

- 外部行为: `bsim rerun` 在 `history/iter-<old>` 存在碰撞或旋转失败时提前拒绝并回滚已移动目录，避免案例目录半截撕裂。
- 影响面: `packages/bizsim-pack/src/lib/write.mjs`, `tests/lib/run/failure-rerun.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-235-rerun-partial-rotation-on-collision.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/failure-rerun.e2e.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-235-rerun-partial-rotation-on-collision`
- 证据坐标: `tests/lib/run/failure-rerun.e2e.mjs :: rerun leaves all iteration directories intact when history target already collides`
- 先红检查: 修复前回归用例失败（`assessment/` 被移走后报 `ENOENT`）；修复后通过
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 1 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-235` in `write.mjs`
