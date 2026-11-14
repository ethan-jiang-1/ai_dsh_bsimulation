---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-panel-authoring-contract
---

# BUG-059: panel gate 要求 spec 未规定的四个标签

## 症状

一个**语义上完整**的 PANEL.md（四类内容都有，但没有精确的
`consensus`/`dissent`/`conditions`/`unanswered` 标签）被 panel gate 拒绝：

```text
PANEL.md:
  The panel agrees on the recommendation.
  One lens dissents on timing.
  Proceed only after the pilot.
  The pricing question remains open.

=> ok:false
   PANEL.md does not report consensus
   PANEL.md does not report dissent
   ...
```

## 根因

`packages/bizsim-pack/src/lib/gates/panel.mjs` 的 `PANEL_REPORTS` 用精确标签 + 冒号/
heading 解析；spec 只要求报告四类内容，没有规定标签，`simulate` skill 也没有给出
作者格式。fix 把“有内容”收紧成了“有标签”。

## 复现

```sh
# 建合法 RUBRIC/brief/3 verdict；PANEL.md 写上面四句；node checkPanel(run)
# => 四个 'does not report ...'
```

## 本该红的检查

`artifact-gates.spec.mjs` 的新测试用带标签的 PANEL；没有“无标签但语义完整”的合法输入，也
没有 skill/模板与 gate 的标签契约。

## 修好判据

- 二选一并保持一致：
  1. 在 `simulate` skill / scaffold 中明确要求四个标签，gate 继续按标签；
  2. gate 接受自然语言报告（例如按段落/关键词/四类语义），并加合法无标签用例。
- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `a semantic PANEL without labels is
  accepted`（若选 2）或 `the simulate skill names the four labels`（若选 1）。
- 空/占位 PANEL 仍失败。

## 修复关联

- 期望 `fix: direct`（gate 或 skill/模板的契约对齐）。
- oracle：`openspec/specs/expert-panel/spec.md:68-72`（语义要求，无标签要求）。
