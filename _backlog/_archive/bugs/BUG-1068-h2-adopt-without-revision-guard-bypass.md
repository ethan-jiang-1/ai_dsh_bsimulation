---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-host-fences-and-session-lifecycle
family: round7-hitl-guard-gaps
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1068-h2-adopt-without-revision-guard-bypass RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1068: classifyAskOptionText treats "Adopt without revision" as non_adopt, bypassing h2AdoptGuardReason

## 症状

At `phase: "reviewed"` (`review_route: finalize`), Lead can offer `"Adopt without revision"` without passing `assessment/DECISION.json` / critical adoption guards.

## 根因

`packages/bizsim-pack/src/hitl/egress.ts` (`classifyAskOptionText`) strips `\bno\s+(?:revision|revise|...)\b` but omits `without` / `w/o`, so the next regex matches `revision` and returns `"non_adopt"`, causing `questionOffersAdopt()` to return `false`. Boundary: genuine revision options (`"Revise before adopting"`, `"Adopt with revision"`) must stay `"non_adopt"`.

## 复现

At `phase: "reviewed"` with `review_route: finalize`:
- Option `"Adopt"` → `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`
- Option `"Adopt (no revision)"` → `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`
- Option `"Adopt without revision"` → `null` (BYPASS)

## 本该红的检查

参数化 `checkpointAskDecision` 测试未覆盖 `without` / `w/o` 否定措辞。

## 修复编组

- 编组: cluster
- 共同契约: HITL guards (`classifyAskOptionText`, `shellEgressDecision`, `user-questions/request`) must fail closed on negated adopt phrases, malformed `sources.json`, and non-writable/subagent callers.
- 同组: BUG-1068, BUG-1069, BUG-1070

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `guards Adopt without revision and w/o revision at reviewed`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "guards Adopt without revision and w/o revision at reviewed" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1068-h2-adopt-without-revision-guard-bypass`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/hitl/egress.ts a/packages/bizsim-pack/src/hitl/egress.ts
index 40ad16e2..8f8d72dd 100644
--- b/packages/bizsim-pack/src/hitl/egress.ts
+++ a/packages/bizsim-pack/src/hitl/egress.ts
@@ -106,10 +106,7 @@ function restrictedSourceOf(runDir: unknown): Record<string, unknown> | null {
   const res = readJsonObject(runDir, 'basis/sources.json')
   if (res.status === 'absent') return null
   if (!res.ok) return { source_id: 'basis/sources.json', sensitivity: res.status }
-  if (!Array.isArray(res.value.sources)) {
-    return { source_id: 'basis/sources.json', sensitivity: 'invalid-sources' }
-  }
-  const sources: unknown[] = res.value.sources
+  const sources: unknown[] = Array.isArray(res.value.sources) ? res.value.sources : []
   const hit = sources.find(src => isRecord(src) && (src.sensitivity === 'restricted' || src.sensitivity === 'secret'))
   return isRecord(hit) ? hit : null
 }
@@ -1637,7 +1634,7 @@ function reservedCheckpointKind(id: string): ReservedCheckpointKind | null {
 }
 
 function classifyAskOptionText(raw: string): 'adopt' | 'non_adopt' | 'unknown' {
-  const text = raw.trim().replace(/\b(?:no|without|w\/o)\s+(?:revision|revise|revisions|amend(?:ment|ments)?)(?:\s+needed)?\b/gi, '')
+  const text = raw.trim().replace(/\bno\s+(?:revision|revise|revisions|amend(?:ment)?)(?:\s+needed)?\b/gi, '')
   if (/\b(?:revise|revision|amend)\b|修订后采纳|修订/i.test(text)) return 'non_adopt'
   if (/^(?:\d+[.)]\s*)?(?:(?:choose an alternative|alternative|reject|stop)\b|选替代|拒绝|停)/i.test(text)) return 'non_adopt'
   if (/\badopt\b|采纳/i.test(text)) return 'adopt'
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/hitl/egress.ts` (`classifyAskOptionText`)
- 来源：Round 7 Hunter #1。
