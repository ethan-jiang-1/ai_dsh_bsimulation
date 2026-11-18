---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: gate-content-presence
---

# BUG-124: panel accepts heading-only or table-only reports

## 症状

`checkPanelReport` 取每个 report 的第一行非空文本，只排除
`tbd|todo|pending|n/a|<...>|-|—`。因此
`## Consensus` 下面只有一个 `### none today` 子标题，或只有一张表头（无数据行），
也算“有内容”；`bsim check --gate panel` 返回 `ok:true`。报告实际上没有任何
consensus/dissent/conditions/unanswered 的内容。

## 根因

[panel.mjs](../../packages/bizsim-pack/src/lib/gates/panel.mjs) 的
`reportContent` 用 `sectionBody` 的第一个非空行；heading 行、table 分隔行、
fenced marker 都是非空。owner：`packages/bizsim-pack/src/lib/gates/panel.mjs`。
boundary：四标签必须仍然存在；真内容（含多行/列表/表格数据）仍然通过；
`kill_criteria` 允许空。证伪：heading-only/table-only 报告让 gate 红，这个观察
就不成立。

## 复现

`node runtime/tmp/explore/low-confidence/probe-more-gates.mjs` 的
`panel-heading-only-consensus` / `panel-table-only-consensus`。
Observed：`green`；Expected：红，说明四个 report 没有正文。

## 本该红的检查

`panel` 自己。`panel-empty` 的修复拦住了空 body 和占位词，但没拦住“结构行冒充
正文”。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-120（a required section's content is data, not structure）
- 同组: BUG-120-assessment-empty-sections（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `panel rejects a heading-only or table-only report`
  同时保持四标签、placeholder、verdict JSON 的 top_strengths/must_answer 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/panel.mjs`。同类位置：
`final` 的 fenced section（[BUG-123](BUG-123-final-empty-sections.md)）是
同一“结构行不是内容”的类。
