---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
---

# BUG-175: a level-1 heading does not end a section, so an appendix supplies empty content

## 症状

FINAL 的 `## Open gaps` 正文为空，紧跟着 `# Appendix` 和 `none`；gate 仍
`ok:true`。BASIS 的 `## Readiness Summary` 只有表头+分隔线，移到末尾再加
`# Appendix` 和一行 prose，basis gate 也 `ok:true`。一个 level-1 heading 没有
结束 `##` section，appendix 的内容被算进 required section。

## 根因

[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的
`parseDocument` 跳过 level-1 headings（不加入 `sections`），
`wireSectionHierarchy` 只在 `sections` 上计算 ends；G6 说 body 到下一个
level ≤ 自己的 heading，level 1 应该结束 level 2。owner：
`packages/bizsim-pack/src/lib/document.mjs`。boundary：真正的 `##`/`###`
section 不变；fenced code 里的 `#` 不变；level-1 之后的正文不应属于前一个
`##`。证伪：B1/B2 变红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`：
`B1-final-open-gaps-appendix` → final ok:true；
`B2-basis-readiness-appendix` → basis ok:true；
`B3-basis-appendix-second-table` → G13（appendix 表被算进 Coverage）。
结果在 `.../parsers/gate-results.json`。

## 本该红的检查

G6 的 section body 规则、decision-brief 的非空 Open gaps、run-gates 的
“table scaffold is not content”。现有
[document.spec.mjs](../../tests/lib/method/document.spec.mjs) 的 G6 只测
subsection；`sectionBody` 测试只停在下一个 H2；没有第二个 H1 的 fixture。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-164（the grammar sees only visible structure）
- 同组: BUG-164-html-comment-content-satisfies-gate（primary）

## 修好判据

- 永久回归: `tests/lib/method/document.spec.mjs` :: `a level-1 heading ends a level-2 section`
  同时保持 subsection 结束、`##`/`###` 正常、fenced heading。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/document.mjs`。同类位置：
[BUG-164](BUG-164-html-comment-content-satisfies-gate.md) 的 section 结构解析。
