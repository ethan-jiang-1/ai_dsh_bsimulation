---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1092-sources-check-decision-refs-hardcodes-col-zero -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1092: sources.checkDecisionRefs hardcodes row[0] for D-ID, skipping dangling SRC-* on reordered tables

## 症状

Reordering `assessment/DECISIONS.md` so `D-ID` moves from column 0 to column 1 causes `checkSources` to skip every `SRC-*` citation check — passing dangling `SRC-999` while `checkAssessment` rejects it.

## 根因

`packages/bizsim-pack/src/lib/gates/sources.ts` (`checkDecisionRefs`) resolves `evidence_refs` by header name but hardcodes `/^D-\d+$/.test((row[0] ?? "").trim())`, diverging from `packages/bizsim-pack/src/lib/gates/assessment.ts` (`registerColumn(headers, "d-id")`). Boundary: normal column order stays checked.

## 复现

Table `| Claim / Judgment | D-ID | basis_refs | evidence_refs | ... |` with row `| Fake claim | D-1 | B-1 | SRC-999 | ... |`:
- `checkSources`: `{ ok: true, errors: [] }`
- `checkAssessment`: `{ ok: false, errors: ["D-1 evidence SRC-999 is not in basis/sources.json"] }`

## 本该红的检查

缺少重排列顺序下 `checkSources` 与 `checkAssessment` 的一致性测试（同 Round 6 `BUG-971`/`975` 族）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `resolves D-ID column by header name in checkSources even on reordered tables`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "resolves D-ID column by header name in checkSources even on reordered tables" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1092-sources-check-decision-refs-hardcodes-col-zero` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index f6565502..dd2ed507 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -297,12 +297,10 @@ function checkDecisionRefs(runDir: string, ids: ReadonlySet<string>, errors: str
   if (!files.exists(file)) return
   const table = registerTable(parseDocument(files.read(file)))
   if (!table) return
-  const idCol = registerColumn(table.headers, 'd-id')
-  const dIdCol = idCol >= 0 ? idCol : 0
   const evidenceCol = registerColumn(table.headers, 'evidence_refs')
   if (evidenceCol < 0) return
-  for (const cells of table.data.filter(row => /^D-\d+$/.test((row[dIdCol] ?? '').trim()))) {
-    const id = cells[dIdCol]?.trim() ?? ''
+  for (const cells of table.data.filter(row => /^D-\d+$/.test((row[0] ?? '').trim()))) {
+    const id = cells[0]?.trim() ?? ''
     const evidence = cells[evidenceCol] ?? ''
     for (const token of sourceTokens(evidence)) {
       if (!ids.has(token)) errors.push(`${id} evidence cites ${token}, which is not in basis/sources.json`)
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/sources.ts` (`checkDecisionRefs`)
- `packages/bizsim-pack/src/lib/gates/assessment.ts` (`checkSettlement`)
- 来源：Round 7 Hunter #3。
