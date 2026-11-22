# Tasks

## 1. One predicate

- [x] 1.1 Red: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `an empty recommendation is ready, not missing`
- [x] 1.2 Red: `tests/contracts/cockpit-documents.spec.mjs` :: `the Brief renders noRecommendation for an empty recommended`
- [x] 1.3 `validateAsk` treats an empty/whitespace/absent value as no recommendation and keeps the label/index check
- [x] 1.4 Update `checks/test/suite-census.json`; re-cut `_dist/安装手册.md`

## 2. Sighting

- [x] 2.1 Real entry: the projection/brief for a case with `ask.recommended: ""` is
  ready and shows `未给出推荐` instead of the missing-field box
- [x] 2.2 Falsifier: restore the old presence guard; the named regression goes red

## Delivery Record

- 外部行为: 空/省略/纯空白的 `ask.recommended` 是合法状态：readiness 不再报 `missing:ask.recommended`，Brief 显示“未给出推荐”；非空值仍必须是 option label 或 index；`ask.options` 仍至少两个。
- 影响面: `packages/bizsim-pack/src/lib/brief-core.mjs`, `tests/lib/cockpit/brief-readiness.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：`runtime/verify-wave/f` 上 `readiness.state=not_ready`、`completeness=missing:ask.recommended`；修复后 readiness 用例与渲染用例 PASS（`brief-readiness.spec`、`cockpit-documents.spec`、`brief.e2e`、`cli/brief.e2e` 共 51 例），真实 projection 变为 `ready_with_gaps`/`complete`/`missing: []`；`pnpm backlog:prove-red` RED→GREEN；全量 `pnpm test` 除 spec-trace 先加行外全绿；`pnpm verify:fast` 19 gates PASS。
- 证据坐标: `tests/lib/cockpit/brief-readiness.spec.mjs` :: `an empty recommendation is ready, not missing`
- 先红检查: 未修树上空 `recommended` 被记为缺失；断言 `completeness !== missing:ask.recommended` 失败。
- 未执行的检查: none

## Deviation Register

- none: no deviation
