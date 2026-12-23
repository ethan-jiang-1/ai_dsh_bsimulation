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
review_note: pnpm backlog:prove-red BUG-1100-write-brief-masks-invalid-decisions-recorded-type -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1100: writeBrief normalizes invalid provenance.decisions_recorded before validateBrief runs

## 症状

When `assessment/DECISION.json` contains `provenance.decisions_recorded: "NOT_AN_ARRAY"`, `validateBrief` rejects it, yet `writeBrief` silently replaces it with `["DEC-001"]` and returns `{ ok: true }`.

## 根因

`packages/bizsim-pack/src/lib/brief-render.ts` (`writeBrief`, `syncRecordedDecisions`) coerces non-array `decisions_recorded` to `[]` via `array(...)` and appends confirmed ledger IDs *before* calling `validateBrief`. Boundary: valid array `decisions_recorded` keeps syncing normally.

## 复现

- `validateBrief` direct: `["provenance.decisions_recorded: must be an array"]`
- `writeBrief`: `{"ok":true,...}`, written `decisions_recorded: ["DEC-001"]`.

## 本该红的检查

缺少 `writeBrief` 与 `validateBrief` 的 owner-pair 拒收一致性测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `refuses non-array provenance.decisions_recorded in writeBrief before normalizing`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "refuses non-array provenance.decisions_recorded in writeBrief before normalizing" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1100-write-brief-masks-invalid-decisions-recorded-type` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-render.ts a/packages/bizsim-pack/src/lib/brief-render.ts
index f5323bcf..d7f9f450 100644
--- b/packages/bizsim-pack/src/lib/brief-render.ts
+++ a/packages/bizsim-pack/src/lib/brief-render.ts
@@ -334,10 +334,6 @@ export function writeBrief(runDir: string, deps: { readonly rename?: RenameSyncF
       errors: [`run_schema_version ${state.run_schema_version ?? 'legacy'} is brief-legacy; --write requires v${BRIEF_SCHEMA_VERSION} and does not migrate`],
     }
   }
-  const rawRecorded = brief.provenance?.decisions_recorded
-  if (rawRecorded !== undefined && !Array.isArray(rawRecorded)) {
-    return { ok: false, errors: ['provenance.decisions_recorded: must be an array'] }
-  }
   let synced: DecisionBrief
   try {
     synced = syncRecordedDecisions(runDir, brief)
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-render.ts` (`syncRecordedDecisions`, `writeBrief`)
- `packages/bizsim-pack/src/lib/brief-core.ts` (`validateBrief`)
- 来源：Round 7 Hunter #3。
