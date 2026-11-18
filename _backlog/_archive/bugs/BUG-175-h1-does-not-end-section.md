---
status: 已修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
review: agent
reviewed: 2026-11-19
reviewer: subagent:39cdf61d-0d75-4071-9eda-25d9dc43635b
review_note: backlog:prove-red BUG-175-h1-does-not-end-section RED then GREEN (its own named regression, minimal patch)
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

- 先红: `node --test --test-name-pattern="a level-1 heading ends a level-2 section" tests/lib/method/document.spec.mjs` -> `## Open gaps` 空段后接 `# Appendix` prose 仍算内容
- 后绿: 同一命令 -> pass；相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-175-h1-does-not-end-section`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/document.mjs b/packages/bizsim-pack/src/lib/document.mjs
index e81ecf7..7e69b99 100644
--- a/packages/bizsim-pack/src/lib/document.mjs
+++ b/packages/bizsim-pack/src/lib/document.mjs
@@ -231,5 +231,5 @@ function wireSectionHierarchy(sections, byName, headings) {
   // G6: a section body ends at the next heading of level <= its own; a level-1
   // heading is a boundary even though it is not a section.
-  const ordered = [...headings].sort((left, right) => left.start - right.start);
+  const ordered = [...sections].sort((left, right) => left.start - right.start);
   for (const section of sections) {
     const next = ordered.find((heading) => heading.start > section.start && heading.level <= section.level);
```

## 修复关联

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/method/document.spec.mjs`。本卡的补丁是 H1 边界机制的整块回退（heading 收集 + wireSectionHierarchy），不含 comment/level/splitRow。
