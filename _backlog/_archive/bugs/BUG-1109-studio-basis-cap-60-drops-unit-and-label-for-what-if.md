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
review_note: pnpm backlog:prove-red BUG-1109-studio-basis-cap-60-drops-unit-and-label-for-what-if -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1109: CAPS.basis = 60 truncates referenced Basis items, stripping unit/label and bypassing client unit checks

## 症状

With >60 Basis items where a derived metric references `B-65`, `studio.ts` truncates `studio.basis.items` to 60 entries while keeping `model.numericBasis["B-65"]`. The client loses `B-65` label/unit and passes `inputUnits[param] = ""`, bypassing client-side unit validation.

## 根因

`packages/bizsim-pack/src/cockpit/studio.ts` (`CAPS.basis = 60`, `readBasis`) drops referenced items beyond index 60 while `packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`isValidWhatIfUnits`, `extractWhatIfDrivers`) looks up units/labels exclusively in `basis.items`. Boundary: total list display cap remains bounded while referenced IDs retain metadata.

## 复现

Create 65 Basis items with `B-65` (`{ value: 1000, unit: "EUR", label: "Item 65" }`) referenced by `calc.runway.v1`:
- `{ basisItemsCount: 60, truncated: true, b65Driver: { id: "B-65", param: "cash", label: "cash", unit: "", base: 1000 } }`.

## 本该红的检查

缺少 >60 Basis 条目时的服务端/客户端 what-if 投影一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `preserves referenced Basis unit and label beyond CAPS.basis = 60 in buildStudioDetail`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "preserves referenced Basis unit and label beyond CAPS.basis = 60 in buildStudioDetail" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1109-studio-basis-cap-60-drops-unit-and-label-for-what-if` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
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

- `packages/bizsim-pack/src/cockpit/studio.ts` (`CAPS.basis`, `readBasis`)
- `packages/bizsim-pack/src/client/contract/what-if-calc.ts` (`isValidWhatIfUnits`, `extractWhatIfDrivers`)
- 来源：Round 7 Hunter #4（RE-51 有损投影审计）。
