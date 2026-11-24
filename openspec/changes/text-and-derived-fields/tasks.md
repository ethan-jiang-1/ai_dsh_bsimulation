# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Reject CR/LF in every brief string (`checkScalarLines`); add repeated-field, posture, and question checks to `compassErrors`; keep the two by-contract directories allowed in the required-path loop
- [x] 1.3 Record the new counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim brief --write` with a folded field, and `bsim check --gate structure` on a hand-edited CURRENT.md
- [x] 2.2 Falsifier: revert the scalar rule or a compass check; the regression goes red

## Delivery Record

- 外部行为: brief 的字符串字段含换行时校验具名失败、`--write` 拒绝；CURRENT.md 的字段行重复、`posture` 或 `## Question` 与派生源不符时 structure 门禁失败；其余案例行为不变。
- 影响面: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/run/state.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/run/state.e2e.mjs tests/lib/gates/brief.e2e.mjs tests/lib/run/navigation.e2e.mjs tests/lib/run/on-demand.e2e.mjs tests/lib/cockpit/brief-readiness.spec.mjs tests/lib/cockpit/reachability.spec.mjs tests/lib/gates/artifact-gates.spec.mjs` (130/130), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/gates/brief.e2e.mjs`, `tests/lib/run/state.e2e.mjs`
- 先红检查: 两个新回归在修复前失败（多行标量被接受、CURRENT.md 的伪造未报），修复后 130/130
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `a3ff5b4f`，APPROVE）指出新的 posture/Question 检查未按 `versioned` 收口（legacy 手写 compass 会误报）、目录豁免未写进 spec；已在同一 change 内按 `versioned` 收口并在 delta 里写明目录契约

## Deviation Register

- none: scoped to `BUG-259` and `BUG-270`
