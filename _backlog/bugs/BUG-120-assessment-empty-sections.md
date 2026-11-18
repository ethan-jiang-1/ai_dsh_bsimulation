---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: gate-content-presence
---

# BUG-120: assessment accepts empty or fenced Core conclusion and Human decisions needed

## 症状

`checkAssessment` 只要求两个 heading 存在：`## Core conclusion` 与
`## Human decisions needed`。把其中一个的正文清空（或只放一个 fenced block），
`bsim check --gate assessment` 仍返回 `ok:true`。一个没有结论、也没有待决事项的
assessment 因此可以通过自己的 gate。

## 根因

[assessment.mjs](../../packages/bizsim-pack/src/lib/gates/assessment.mjs) 用
`hasSection` 判断 heading 存在，不读 section body；`checkSettlement` 只在
`Core conclusion` 有 D-* 引用时检查引用，空 body 不产生任何错误。
owner：`packages/bizsim-pack/src/lib/gates/assessment.mjs`。boundary：
`source_iteration`/`source_basis_digest`、D-* 行、settlement 规则必须不变。
证伪：空 body 让 gate 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-gate-empties.mjs` 的三个
`assessment-*` case；或手工：`freshRun()` → `writeBasis` + `writeAssessment` →
把 `## Core conclusion` 的 body 清空 → `runGate(runDir, 'assessment')`。
Observed：`green`；Expected：红，说明 section 没有内容。

## 本该红的检查

`assessment` 自己。heading 是形状，正文才是结论；`final`/`panel` 已经有
empty/placeholder 的负例，assessment 没有。

## 修复编组

- 编组: cluster
- 共同契约: a required section's content is judged on data — unfenced prose lines or table data rows; headings, table scaffolding, and fenced blocks are not content.
- 同组: BUG-121-basis-empty-readiness, BUG-122-sources-empty-coverage, BUG-123-final-empty-sections, BUG-124-panel-empty-reports
- 不并组: B/C/D 是扫描边界（shipped dot 条目、redirect 目标、flag 路径），owner 不同；本组是同一谓词在五个产品 gate 的落点。

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `assessment rejects an empty or fenced required section`
  同时保持现有 D-* settlement、`source_iteration`/`source_basis_digest` 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/assessment.mjs`。同类位置：
`## Human decisions needed` 同样只被 `hasSection` 检查。
