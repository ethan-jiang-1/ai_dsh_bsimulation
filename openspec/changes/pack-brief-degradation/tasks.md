# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression and observe RED
- [x] 1.2 Degrade on a multi-line brief scalar and fold every rendered value
- [x] 1.3 Record the new count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim pack` on a brief with a folded scalar
- [x] 2.2 Falsifier: revert the guard; the regression goes red

## Delivery Record

- 外部行为: brief 的字符串带换行时 `bsim pack` 页面 `degraded: true` 并点名 `assessment/DECISION.json`，换行与行首块标记不会变成页面结构；合法 brief 的页面字节不变。
- 影响面: `packages/bizsim-pack/src/lib/pack.mjs`, `tests/lib/delivery/pack.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/delivery/*.mjs tests/cli/commands.spec.mjs` (61/61), `node checks/test/census.mjs`
- 证据坐标: `tests/lib/delivery/pack.e2e.mjs`
- 先红检查: 新回归在修复前失败（页面 clean 且注入标题），修复后通过
- 未执行的检查: 全量 test/mutants/verify（本批收尾统一执行）

## Deviation Register

- 全量 `validateBrief` 降级不采用：仓库的 pack fixtures 是刻意最小 brief，全量降级会让 12 个既有页面用例失效；按卡的注入面（多行标量）收口，其余缺陷仍由 brief 门禁负责
