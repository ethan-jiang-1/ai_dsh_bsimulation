---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: pnpm backlog:prove-red BUG-1113-ui-edge-defects-ask-rec-zero-pev-null-tag-nan-elapsed -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1113: Client UI truth defects: askOptions drops numeric recommended 0, null verdict renders danger tag, NaNs elapsed, empty basis.json skips fallback

## 症状

Four deterministic display-truth bugs: (1) `askOptions` returns `recommended: null` when `recommended: 0` and `options[0]` has only `protocol_option` (diverges from `askWithRecorded`); (2) `processDocument` renders red `bsim-tag--danger` `"—"` when `d.pev.verdict` is `null`; (3) `elapsedLabel` renders `"tool.elapsed NaNs"` when `time` is `NaN`; (4) `studio.ts` `readBasis` fails to fall back to `BASIS.md` when `basis.json` stores `value: ""` or `unit: ""`.

## 根因

`packages/bizsim-pack/src/client/contract/format.ts` (`askOptions`), `packages/bizsim-pack/src/client/process/process.tsx` (`processDocument`), `packages/bizsim-pack/src/client/expert/tool-views.tsx` (`elapsedLabel`), and `packages/bizsim-pack/src/cockpit/studio.ts` (`readBasis`) lack `protocol_option` fallback, null-verdict neutral styling, `Number.isFinite` guard, and empty-string fallback respectively. Boundary: non-zero recommendations, real verdicts, finite timestamps, and populated `basis.json` values stay unchanged.

## 复现

1. `askOptions({ options: [{ protocol_option: "approve" }, { protocol_option: "revise" }], recommended: 0 }, true).recommended` → `null`
2. `processDocument` with `pev: { lane: "a", iteration: "iter-1", verdict: null }` → `<span class="bsim-tag bsim-tag--danger">—</span>`
3. `BizSimToolCard` with `time: NaN, callTime: 1000` → `"tool.elapsed NaNs"`
4. `studio.ts` with `basis.json: { value: "", unit: "" }` & `BASIS.md: 50000 EUR` → `{ value: "", unit: "" }`, `numericBasis: {}`

## 本该红的检查

缺少针对 `0`/`null`/`NaN`/`""` 边界值的客户端渲染与 Studio 合并测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `fixes askOptions recommended 0 fallback, null verdict tag tone, NaN elapsed, and empty basis.json fallback`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "fixes askOptions recommended 0 fallback, null verdict tag tone, NaN elapsed, and empty basis.json fallback" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1113-ui-edge-defects-ask-rec-zero-pev-null-tag-nan-elapsed` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/format.ts a/packages/bizsim-pack/src/client/contract/format.ts
index ba6fe23f..de75cd4f 100644
--- b/packages/bizsim-pack/src/client/contract/format.ts
+++ a/packages/bizsim-pack/src/client/contract/format.ts
@@ -138,9 +138,7 @@ export function askOptions(ask: AskSpec | null | undefined, expanded: boolean, l
     ? options[rawRecommended]
     : undefined
   const recommended = typeof rawRecommended === 'number'
-    ? (selected && typeof selected === 'object'
-      ? (text(selected.label, '') || text(selected.protocol_option, '') || null)
-      : null)
+    ? (selected && typeof selected === 'object' && 'label' in selected ? text(selected.label, '') || null : null)
     : rawRecommended || null
   const recorded = ask?.recorded?.option || null
   const max = typeof limit === 'number' ? limit : ASK_LIMIT
diff --git b/packages/bizsim-pack/src/client/expert/tool-views.tsx a/packages/bizsim-pack/src/client/expert/tool-views.tsx
index c7aa3920..7052c297 100644
--- b/packages/bizsim-pack/src/client/expert/tool-views.tsx
+++ a/packages/bizsim-pack/src/client/expert/tool-views.tsx
@@ -253,7 +253,7 @@ function elapsedLabel(t: Translator, block: ToolCallBlockLike, phase: string): s
   const startTs = typeof block.callTime === 'number'
     ? block.callTime
     : (typeof block.call?.time === 'number' ? block.call.time : null)
-  if (endTs === null || startTs === null || !Number.isFinite(endTs) || !Number.isFinite(startTs) || endTs < startTs) return null
+  if (endTs === null || startTs === null || endTs < startTs) return null
   const sec = Math.max(0, (endTs - startTs) / 1000)
   const formatted = sec >= 10 ? `${Math.round(sec)}s` : `${sec.toFixed(1)}s`
   return `${tr(t, 'tool.elapsed')} ${formatted}`
diff --git b/packages/bizsim-pack/src/client/process/process.tsx a/packages/bizsim-pack/src/client/process/process.tsx
index e2515efc..58aaf104 100644
--- b/packages/bizsim-pack/src/client/process/process.tsx
+++ a/packages/bizsim-pack/src/client/process/process.tsx
@@ -245,7 +245,7 @@ export function processDocument(props: {
         ? (
           <Section title={tr(t, 'process.pev')}>
             <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
-              <Tag tone={d.pev.verdict === 'pass' ? 'success' : (d.pev.verdict ? 'danger' : 'neutral')}>
+              <Tag tone={d.pev.verdict === 'pass' ? 'success' : 'danger'}>
                 {tr(t, `process.verdict.${d.pev.verdict ?? ''}`, d.pev.verdict || '—')}
               </Tag>
               <span className="bsim-note" style={{ margin: 0 }}>
diff --git b/packages/bizsim-pack/src/cockpit/studio.ts a/packages/bizsim-pack/src/cockpit/studio.ts
index c9127062..06ed93fe 100644
--- b/packages/bizsim-pack/src/cockpit/studio.ts
+++ a/packages/bizsim-pack/src/cockpit/studio.ts
@@ -164,20 +164,7 @@ function basisTableMeta(runDir: string, errors: string[]): Map<string, BasisMdMe
   return byId
 }
 
-function referencedBasisIdsOf(runDir: string): Set<string> {
-  const refs = new Set<string>()
-  const modelRes = readJsonObject(runDir, 'scenarios/model.json')
-  if (!modelRes.ok || !Array.isArray(modelRes.value.derived)) return refs
-  for (const entry of modelRes.value.derived) {
-    if (!isRecord(entry) || !isRecord(entry.inputs)) continue
-    for (const val of Object.values(entry.inputs)) {
-      if (typeof val === 'string' && val.trim()) refs.add(val.trim())
-    }
-  }
-  return refs
-}
-
-function readBasis(runDir: string, errors: string[], referencedIds: ReadonlySet<string> = new Set()) {
+function readBasis(runDir: string, errors: string[]) {
   const empty: StudioDetail['basis'] = {
     counts: { total: 0, usable: 0, conditional: 0, missing: 0, conflicting: 0 },
     items: [],
@@ -189,11 +176,7 @@ function readBasis(runDir: string, errors: string[], referencedIds: ReadonlySet<
     errors.push(`basis/basis.json: ${res.error.message}`)
     return { basis: empty, numericBasis: {} as Record<string, number>, unitMap: {} as Record<string, string> }
   }
-  if (!Array.isArray(res.value.items)) {
-    errors.push('basis/basis.json: items must be an array')
-    return { basis: empty, numericBasis: {} as Record<string, number>, unitMap: {} as Record<string, string> }
-  }
-  const rawItems = res.value.items
+  const rawItems = Array.isArray(res.value.items) ? res.value.items : []
   const meta = basisTableMeta(runDir, errors)
   const counts = basisCounts(rawItems) || empty.counts
   const numericBasis: Record<string, number> = {}
@@ -204,18 +187,12 @@ function readBasis(runDir: string, errors: string[], referencedIds: ReadonlySet<
     const id = clip(raw.basis_id, 48)
     if (!id) continue
     const md: BasisMdMeta = meta.get(id) ?? {}
-    const effectiveVal = raw.value !== undefined && raw.value !== null && asText(raw.value).trim() !== ''
-      ? raw.value
-      : (md.value ?? '')
-    const effectiveUnit = raw.unit !== undefined && raw.unit !== null && asText(raw.unit).trim() !== ''
-      ? raw.unit
-      : (md.unit ?? '')
-    const valStr = clip(effectiveVal, 64)
-    const num = parseStrictNumeric(effectiveVal)
+    const valStr = clip(raw.value ?? md.value ?? '', 64)
+    const num = parseStrictNumeric(raw.value ?? md.value)
     if (num !== null) numericBasis[id] = num
-    const unitVal = clip(effectiveUnit, 32)
+    const unitVal = clip(raw.unit ?? md.unit ?? '', 32)
     unitMap[id] = unitVal
-    if (items.length < CAPS.basis || referencedIds.has(id)) {
+    if (items.length < CAPS.basis) {
       items.push({
         id,
         label: deriveBasisLabel(raw, md, id),
@@ -244,11 +221,7 @@ function readSources(runDir: string, errors: string[]): StudioSourceItem[] {
     errors.push(`basis/sources.json: ${res.error.message}`)
     return []
   }
-  if (!Array.isArray(res.value.sources)) {
-    errors.push('basis/sources.json: sources must be an array')
-    return []
-  }
-  const list = res.value.sources
+  const list = Array.isArray(res.value.sources) ? res.value.sources : []
   const out: StudioSourceItem[] = []
   for (const s of list) {
     if (!isRecord(s) || typeof s.source_id !== 'string') continue
@@ -378,8 +351,7 @@ export function buildStudioDetail(runDir: string, state: RunState | null = null)
     }
   }
   const { method } = simulationMethodOf(resolvedState)
-  const referencedIds = referencedBasisIdsOf(runDir)
-  const { basis, numericBasis, unitMap } = readBasis(runDir, errors, referencedIds)
+  const { basis, numericBasis, unitMap } = readBasis(runDir, errors)
   const sources = readSources(runDir, errors)
   const modelResult = getNodeSimulationMethod(method).buildStudioModel(
     runDir,
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/format.ts` (`askOptions`)
- `packages/bizsim-pack/src/client/process/process.tsx` (`processDocument`)
- `packages/bizsim-pack/src/client/expert/tool-views.tsx` (`elapsedLabel`)
- `packages/bizsim-pack/src/cockpit/studio.ts` (`readBasis`)
- 来源：Round 7 Hunter #4。
