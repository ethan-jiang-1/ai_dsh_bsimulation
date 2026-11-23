# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `unreadable runs directory (EACCES) fails closed across bsim list, readCases, and /bizsim/cases` in `tests/cli/cross-consumer-dirty-home.e2e.mjs` and observe RED
- [x] 1.2 Remove the blanket `try/catch` around `readRunSetEntries(runsDir)` in `packages/bizsim-pack/src/cockpit/cases.mjs`
- [x] 1.3 Update `checks/test/suite-census.json`, verify `pnpm backlog:prove-red BUG-230-cases-swallows-eacces-on-runs` RED→GREEN, re-cut `0.5.6`, and complete independent subagent review

## 2. Sighting

- [x] 2.1 Real entry: `bsim list --workspace <ws>`, `readCases([ws])`, and `POST /bizsim/cases` on `chmod 000 <ws>/runs`
- [x] 2.2 Falsifier: reverse patch in `BUG-230` causes `cross-consumer-dirty-home.e2e.mjs` regression to fail

## Delivery Record

- 外部行为: 当工作区 `runs/` 存在但不可读（`EACCES`）时，`readCases([ws])` 与 `POST /bizsim/cases`（`400`）均与 `bsim list` 一致拒绝，不再吞错返回 `isWorkspace: false, runs: []`；`runs/` 缺失与单案例 `row.error` 降级行为保持不变。
- 影响面: `packages/bizsim-pack/src/cockpit/cases.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-230-cases-swallows-eacces-on-runs.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/cross-consumer-dirty-home.e2e.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm openspec:check`, `pnpm export-dist`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-230-cases-swallows-eacces-on-runs`
- 证据坐标: `tests/cli/cross-consumer-dirty-home.e2e.mjs :: unreadable runs directory (EACCES) fails closed across bsim list, readCases, and /bizsim/cases`
- 先红检查: 修复前回归用例失败（`readCases` 未抛错而是吞掉 `EACCES`）；修复后全绿
- 未执行的检查: `pnpm test`, `pnpm test:mutants`, `pnpm verify`（将在 Wave 2 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-230` in `cockpit/cases.mjs`
