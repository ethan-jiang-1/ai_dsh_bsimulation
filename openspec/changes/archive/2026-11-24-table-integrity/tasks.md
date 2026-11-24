# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions and observe RED
- [x] 1.2 Compare the eight declared fields in `checkBasis`, and add the id set to `checkTable` and `checkCoverage`
- [x] 1.3 Record the new counts in `checks/test/suite-census.json` and the panel fixture's `lens` (carry-over from `panel-lens-identity`)

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'basis'|'frame'|'sources')` with a drifted field and a duplicated id
- [x] 2.2 Falsifier: revert the join or the set; the named regression goes red

## Delivery Record

- 外部行为: `bsim check --gate basis` 现在按 id 联结两个视图并逐字段比较八个声明字段（不一致时报 `B-001 basis.json role "x" != Basis Items "y"`）；`frame` 与 `sources` 门禁对同名 id 报重复；一致且唯一的正常案例行为不变。
- 影响面: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`, `tests/helpers/bundle/panel.mjs`, `checks/quality/complexity-budget.json`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/frame-binding.spec.mjs tests/lib/gates/sources.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs tests/lib/run/run.spec.mjs` (114/114), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`
- 先红检查: 两个新回归在修复前失败（drift 未报、重复未报），修复后 114/114
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）
- 审查修正: 独立审查（subagent `17f5140b`，APPROVE）指出跨视图比较对反引号/空白过于字面；已在同一 change 内归一（去反引号、折叠空白）后比较；`checkBasis` 因新增规则超过复杂度上限，已把两个视图的校验拆成 `checkMarkdownView`/`checkJsonView`/`checkViewAgreement` 并从 allowlist 移除对应条目

## Deviation Register

- none: scoped to `BUG-261` and `BUG-266`
