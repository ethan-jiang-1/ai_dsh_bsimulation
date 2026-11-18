---
status: 已修
opened: 2026-11-19
severity: P2
fix: markdown-structure-integrity
review: agent
reviewed: 2026-11-19
reviewer: subagent:39cdf61d-0d75-4071-9eda-25d9dc43635b
review_note: backlog:prove-red BUG-183-heading-level-ignored RED then GREEN (its own named regression, minimal patch)
---

# BUG-183: a deeper heading satisfies a required ## section

## 症状

把 BASIS 的 `## Basis Items` 改成 `### Basis Items`，basis gate 仍
`ok:true`；`## Coverage` 改成 `#### Coverage`，sources gate 仍绿；把
`### Coverage` 嵌在 `## Notes` 下也绿。requirement 文本写的是
`## Basis Items` / `## Coverage`，但查找忽略 heading level，任何深度的同名
section 都能满足。

## 根因

[document.mjs](../../packages/bizsim-pack/src/lib/document.mjs) 的
`normalizeHeading` 不带 level，`findSection` 按 `byName` 查；
[md.mjs](../../packages/bizsim-pack/src/lib/md.mjs) 的 `hasSection` 同样忽略
level。owner：`packages/bizsim-pack/src/lib/document.mjs` +
`src/lib/md.mjs`。boundary：真正的 `##` section 不变；`###` 子 section 的
ownership 不变；required 顶层 section 不能由更深 heading 满足。证伪：`###`
让 gate 红，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/parsers/probe-gates.mjs`：
`H1-basis-items-level3` → basis ok:true；
`H2-coverage-level4` → sources ok:true；
`H4-nested-coverage` → sources ok:true。证据 `.../artifacts/H*/result.json`。

## 本该红的检查

simulation-basis 的 `## Basis Items`/`## Coverage` 文本、G6/G7 的 heading
语义。现有
[artifact-gates.spec.mjs](../../tests/lib/gates/artifact-gates.spec.mjs) 只用
`##`；[document.spec.mjs](../../tests/lib/method/document.spec.mjs) 没有
level-sensitive required section 测试。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-164（the grammar sees only visible structure）
- 同组: BUG-164-html-comment-content-satisfies-gate（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `a required section is not satisfied by a deeper heading`
  同时保持真正的 `##`、subsection ownership、normalize case/whitespace。

## 红绿证据

- 先红: `node --test --test-name-pattern="a required section is not satisfied by a deeper heading" tests/lib/gates/artifact-gates.spec.mjs` -> `### Basis Items` 满足 required `##` section
- 后绿: 同一命令 -> pass；相关套件全绿
- 变异: `pnpm backlog:prove-red BUG-183-heading-level-ignored`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/document.mjs b/packages/bizsim-pack/src/lib/document.mjs
index e81ecf7..27ef532 100644
--- a/packages/bizsim-pack/src/lib/document.mjs
+++ b/packages/bizsim-pack/src/lib/document.mjs
@@ -480,21 +480,7 @@ export function unfencedText(doc) {
 export function findSection(doc, heading) {
   assertStructuralClean(doc);
-  const raw = String(heading ?? '').trim();
-  const explicit = raw.match(/^(#{1,6})\s+/);
-  const level = explicit ? explicit[1].length : 2;
-  const name = normalizeHeading(raw);
-  const section = doc.sections.find((candidate) => candidate.level === level && candidate.normalized === name);
-  if (!section) {
-    // A generic lookup still surfaces a cross-parent duplicate at another level;
-    // an unambiguous deeper heading is simply not the required section.
-    const fallback = doc.byName.get(name);
-    if (fallback) {
-      assertSectionClean(fallback);
-      if (fallback.flatAmbiguous) {
-        throw new GrammarError(RULE.DUPLICATE, `heading "${fallback.name}" appears under multiple parent sections`);
-      }
-    }
-    return null;
-  }
+  const name = normalizeHeading(heading);
+  const section = doc.byName.get(name);
+  if (!section) return null;
   assertSectionClean(section);
   if (section.flatAmbiguous) {
```

## 修复关联

fixed by `markdown-structure-integrity`；owner `packages/bizsim-pack/src/lib/document.mjs`（+`packages/bizsim-pack/src/lib/md.mjs`），回归在 `tests/lib/gates/artifact-gates.spec.mjs`。本卡的补丁只回退 findSection 的 level 匹配（含 G8 fallback），不含 comment/H1/splitRow。
