# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `adopt refuses when target workspace is inside source case` in `tests/cli/adopt.e2e.mjs` and observe RED
- [x] 1.2 Add `checkOverlap: true` to `withCaseMove` in `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-229-adopt-missing-overlap-check` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `bsim adopt <src> --workspace <src>/subws --slug self --move`
- [x] 2.2 Falsifier: reverse patch in `BUG-229` causes `adopt.e2e.mjs` regression to fail

## Delivery Record

- 外部行为: `bsim adopt` 在源案例与目标工作区互相包含时在创建 `runs/` 与暂存拷贝前退出 `2` 并报错 `the target is inside the source`。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `tests/cli/adopt.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-229-adopt-missing-overlap-check.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/adopt.e2e.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-229-adopt-missing-overlap-check`
- 证据坐标: `tests/cli/adopt.e2e.mjs :: adopt refuses when target workspace is inside source case`
- 先红检查: 修复前复现 `ENAMETOOLONG` 无限递归拷贝；修复后 `adopt.e2e.mjs` 全绿
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 2 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-229` in `adopt.mjs`
