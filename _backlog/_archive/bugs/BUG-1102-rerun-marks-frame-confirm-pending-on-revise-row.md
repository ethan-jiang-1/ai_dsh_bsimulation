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
review_note: backlog:prove-red BUG-1102 RED -> GREEN (verified in task-1062 batch at 88186969); independent review APPROVED by f8aebb69 + 3434cba0
---

# BUG-1102: bsim rerun renders CURRENT.md as H0 confirmed when archived frame_run row is revise/reject

## 症状

When `history/iter-0/decisions/DECISIONS.md` contains only a confirmed `frame_run` with option `revise` or `reject`, `bsim rerun` treats it as `frame_run confirm` and renders `CURRENT.md` as if H0 were confirmed.

## 根因

`packages/bizsim-pack/src/lib/ledger.ts` (`archivedDecisionLines`) returns every confirmed `frame_run` row regardless of `option`, and `packages/bizsim-pack/scripts/bsim/commands/rerun.ts` turns `.length > 0` into `pending: { type: "frame_run", option: "confirm" }`. Boundary: a carried `frame_run confirm` row continues carrying confirm state.

## 复现

Archived `history/iter-0/decisions/DECISIONS.md` with only `| DEC-001 | frame_run | intake | revise | none | user | confirmed | needs changes |`:
- `archivedDecisionLines(runDir, old, "frame_run")` returns that `revise` row (length 1).

## 本该红的检查

`bsim rerun` 测试未覆盖归档中只有 `frame_run revise`/`reject` 的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `excludes confirmed frame_run revise/reject rows from archivedDecisionLines`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "excludes confirmed frame_run revise/reject rows from archivedDecisionLines" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1102-rerun-marks-frame-confirm-pending-on-revise-row` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.ts a/packages/bizsim-pack/src/lib/ledger.ts
index 0f081010..f9f5fc12 100644
--- b/packages/bizsim-pack/src/lib/ledger.ts
+++ a/packages/bizsim-pack/src/lib/ledger.ts
@@ -134,11 +134,7 @@ export function archivedDecisionLines(runDir: string, iteration: string | number
     if (!(error instanceof Error && error.name === 'GrammarError')) throw error
     return []
   }
-  const ids = new Set(
-    rows
-      .filter(row => row.type === type && row.status === 'confirmed' && (type !== 'frame_run' || row.option === 'confirm'))
-      .map(row => row.id),
-  )
+  const ids = new Set(rows.filter(row => row.type === type && row.status === 'confirmed').map(row => row.id))
   const lines: string[] = []
   for (const raw of files.read(file).split('\n')) {
     const line = raw.trim()
@@ -590,16 +586,9 @@ export function pendingBlockRequest(runDir: string, problems: string[] | null =
     // Only the writer's own answer resolves a request. A free-form human row on
     // the same route (`bsim feedback --route human_decision`) is not a
     // block_disposition and must not clear one.
-    const evidence = cells[7] ?? ''
-    if (source === 'system' && disposition === 'accepted' && /^block_disposition\b/.test(textVal)) {
-      const decId = /\b(DEC-\d+)\b/.exec(evidence)?.[1] ?? null
-      const confirmed = decId !== null && decisionRows(runDir).some(
-        row => row.id === decId && row.type === 'block_disposition' && row.status === 'confirmed',
-      )
-      if (confirmed) {
-        latest = null
-        continue
-      }
+    if (source === 'system' && /^block_disposition\b/.test(textVal)) {
+      latest = null
+      continue
     }
     if (disposition === 'pending') latest = textVal
   }
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `packages/bizsim-pack/src/lib/ledger.ts` (`archivedDecisionLines`)
- 来源：Round 7 Hunter #3。
