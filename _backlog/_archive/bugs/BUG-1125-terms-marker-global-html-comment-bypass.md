---
status: 已修
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1125-terms-marker-global-html-comment-bypass RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1125: terms.ts retiredHits skips any line containing term-policy in any doc, including HTML comments

## 症状

Although only `docs/glossary.md` retirement register should carry `term-policy`, adding `<!-- term-policy -->` on any line in any live Markdown doc silently disables retired-term detection on that line.

## 根因

`checks/terms.ts` (`retiredHits`) exempts every line matching `term-policy` regardless of file path or comment context. Boundary: `docs/glossary.md` retirement register rows stay exempt.

## 复现

- `retiredHits("This plugin product uses data plane.")` → 2 hits
- `retiredHits("This plugin product uses data plane. <!-- term-policy -->")` → `[]`

## 本该红的检查

`terms.test.ts` 未测试非 glossary 文档中的 `<!-- term-policy -->` 绕过。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/terms.test.ts` :: `the retirement register line in docs/glossary.md is the one allowed spelling`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "the retirement register line in docs/glossary.md is the one allowed spelling" tests/checks/gates/terms.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1125-terms-marker-global-html-comment-bypass`（反向补丁见下）

```diff
diff --git b/checks/terms.ts a/checks/terms.ts
index c1457ccc..98d3da69 100644
--- b/checks/terms.ts
+++ a/checks/terms.ts
@@ -112,10 +112,10 @@ function markdownFiles(root: string): string[] {
   return [...new Set(files)]
 }
 
-export function retiredHits(text: string, options: { allowPolicyMarker?: boolean } = {}): RetiredTermHit[] {
+export function retiredHits(text: string): RetiredTermHit[] {
   const hits: RetiredTermHit[] = []
   text.split('\n').forEach((line, index) => {
-    if (options.allowPolicyMarker && line.includes(TERM_POLICY)) return
+    if (line.includes(TERM_POLICY)) return
     const lower = line.toLowerCase()
     for (const term of RETIRED_TERMS) {
       if (lower.includes(term)) hits.push({ term, line: index + 1, text: line.trim() })
@@ -148,7 +148,7 @@ export function checkTerms(root: string): { ok: boolean; errors: string[] } {
       errors.push(`${rel}: unreadable`)
       continue
     }
-    for (const hit of retiredHits(text, { allowPolicyMarker: rel === LEDGER })) {
+    for (const hit of retiredHits(text)) {
       errors.push(`${rel}:${hit.line}: retired term ${JSON.stringify(hit.term)} — ${hit.text}`)
     }
   }
```

## 修复关联

- `tests/checks/gates/terms.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/terms.ts` (`retiredHits`)
- 来源：Round 7 Hunter #5。
