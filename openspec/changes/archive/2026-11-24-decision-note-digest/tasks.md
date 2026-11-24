# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression and observe RED
- [x] 1.2 Record the machine facts before the user note in `appendDecision`
- [x] 1.3 Record the new count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim decide … --digest <wrong> --note "basis_digest=<right>"` then `bsim check --gate authorize`
- [x] 2.2 Falsifier: revert the order; the regression goes red

## Delivery Record

- 外部行为: 决策行的机器事实排在用户 note 之前，note 里重复 `basis_digest=` 不再改变 authorize 门禁的判定；普通 note 的落盘与解析不变。
- 影响面: `packages/bizsim-pack/src/lib/ledger.mjs`, `tests/lib/run/human-control.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/human-control.e2e.mjs tests/lib/gates/authorize.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/run/run.spec.mjs` (87/87), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/run/human-control.e2e.mjs`
- 先红检查: 新回归在修复前失败（note 影子生效），修复后通过
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）

## Deviation Register

- none: scoped to `BUG-274`
