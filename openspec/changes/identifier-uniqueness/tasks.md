# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Reject duplicate lane numbers in `checkPev`, dedupe `pevAttempts` by number, throw on a repeated DEC id in `decisionRows`, and take `active_decision` into account in `nextDecisionId`
- [x] 1.3 Record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'pev')` with `iter-01`, and `appendDecision` after deleting the newest row
- [x] 2.2 Falsifier: revert the number uniqueness or the `active_decision` term; the regression goes red

## Delivery Record

- 外部行为: PEV 门禁对同一 lane 的重复迭代数字报 `… are the same iteration`；`decisions/DECISIONS.md` 重复 `DEC-*` 时读者抛 `G8` 具名错误；删除最新决策后再次 `decide` 得到递增的新号而不是回收旧号；无歧义 lane 与单调账本行为不变。
- 影响面: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/run/run.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/run/run.spec.mjs tests/lib/gates/pev-contract.e2e.mjs tests/lib/run/failure-rerun.e2e.mjs tests/lib/run/state.e2e.mjs` (108/108), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/run/run.spec.mjs`
- 先红检查: 两个新回归在修复前失败（重复迭代未报、重复 DEC 未报），修复后 108/108
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `ddc8ec2`，APPROVE）给出三条 low：`pevAttempts` 去重时选第一个兄弟目录、`nextDecisionId` 的 `readState` 兜底吞掉一切错误、DEC 重复只有 reader 级断言；均不改变合法行为，`pevAttempts` 的兄弟选择与 CLI 级断言留作后续收口

## Deviation Register

- none: scoped to `BUG-260` and `BUG-265`
