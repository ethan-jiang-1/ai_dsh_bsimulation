# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `webEgressDecision denies null-JSON research/plan.json without throwing` in `tests/cli/cross-consumer-dirty-home.e2e.mjs` and observe RED
- [x] 1.2 Switch `research/plan.json` read in `packages/bizsim-pack/src/hitl/egress.mjs` to `readJsonObject`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-232-egress-crashes-on-null-plan-json` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `webEgressDecision(runDir, 'web_fetch', { url })` with `null` `research/plan.json`
- [x] 2.2 Falsifier: reverse patch in `BUG-232` causes `cross-consumer-dirty-home.e2e.mjs` regression to fail

## Delivery Record

- 外部行为: `webEgressDecision` 通过 `readJsonObject` 读取 `research/plan.json`，遇 `null`/`[]`/损坏 JSON 时返回 `{ kind: 'deny', reason }` 而不抛未捕获 `TypeError`；合法 `approved` 计划的登记 URL 仍放行。
- 影响面: `packages/bizsim-pack/src/hitl/egress.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-232-egress-crashes-on-null-plan-json.md`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/cross-consumer-dirty-home.e2e.mjs tests/hitl/*.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-232-egress-crashes-on-null-plan-json`
- 证据坐标: `tests/cli/cross-consumer-dirty-home.e2e.mjs :: webEgressDecision denies null-JSON research/plan.json without throwing`
- 先红检查: 修复前回归用例抛 `TypeError: Cannot read properties of null (reading 'status')`；修复后全绿
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 2 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-232` in `hitl/egress.mjs`
