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
review_note: pnpm backlog:prove-red BUG-1094-record-schema-version-empty-coercion-and-dup-shadow -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1094: recordSchemaVersionOf coerces empty cell to 0, accepts negatives, and shadows duplicate rows

## 症状

In `RUN_RECORD.md`, an empty `run_schema_version` cell returns `0` (not `null`), negative `-5` is accepted, and duplicate `run_schema_version` rows (`12`, `99`) silently return `12`.

## 根因

`packages/bizsim-pack/src/lib/state.ts` (`recordSchemaVersionOf`) uses `.find(...)` and `Number(row?.[1])` (`Number("") === 0`), with no positivity check or duplicate-row check. Boundary: valid single positive integer version rows continue returning that integer.

## 复现

- Empty cell `""` → `recordSchemaVersionOf`: `0`
- Duplicate rows (`12`, `99`) → `12`
- Negative `-5` → `-5`

## 本该红的检查

`RE-51` Gate 02 空白强转与重复 ID 遮蔽测试未覆盖 `recordSchemaVersionOf`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects empty, negative, and duplicate run_schema_version rows in RUN_RECORD.md`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects empty, negative, and duplicate run_schema_version rows in RUN_RECORD.md" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1094-record-schema-version-empty-coercion-and-dup-shadow` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index fbac1709..76bb22a9 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -128,12 +128,9 @@ export function recordSchemaVersionOf(runDir: string): number | null {
   const file = path.join(runDir, 'RUN_RECORD.md')
   if (!files.exists(file)) return null
   const table = sectionTable(files.read(file), 'Identity')
-  const matches = (table?.data ?? []).filter(cells => cells[0] === 'run_schema_version')
-  if (matches.length !== 1) return null
-  const raw = (matches[0]?.[1] ?? '').trim()
-  if (!/^[1-9]\d*$/.test(raw)) return null
-  const version = Number(raw)
-  return Number.isSafeInteger(version) ? version : null
+  const row = table?.data.find(cells => cells[0] === 'run_schema_version')
+  const version = Number(row?.[1])
+  return Number.isInteger(version) ? version : null
 }
 
 /** Effective schema version from `state.json`, falling back to `RUN_RECORD.md`. */
```

## 修复关联

- `packages/bizsim-pack/src/lib/state.ts` (`recordSchemaVersionOf`)
- 来源：Round 7 Hunter #3。
