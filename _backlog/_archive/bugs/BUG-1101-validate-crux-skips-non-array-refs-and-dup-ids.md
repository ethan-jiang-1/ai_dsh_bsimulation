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
review_note: pnpm backlog:prove-red BUG-1101-validate-crux-skips-non-array-refs-and-dup-ids -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1101: validateCrux allows non-array refs on non-verified rows and duplicate crux ids

## 症状

`validateBrief` returns `[]` for `DECISION.json` containing duplicate `crux[].id` (`"C1"`, `"C1"`) and non-array `refs` (`12345`, `"not-an-array"`) on `not_verified`/`rejected` rows.

## 根因

`packages/bizsim-pack/src/lib/brief-core.ts` (`validateCrux`) guards `if (Array.isArray(rawRefs) && ...)` without rejecting present non-array values, and deduplicates `claim` text without checking duplicate `item.id`. Boundary: omitted/empty arrays on `not_verified`/`rejected` remain valid.

## 复现

Two crux rows both with `id: "C1"`, `refs: 12345` (`not_verified`) and `refs: "not-an-array"` (`rejected`):
- `validateBrief` → `[]`.

## 本该红的检查

`brief-core` schema 校验测试缺少重复 `crux[].id` 与非数组 `refs` 反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `rejects duplicate crux ids and non-array crux refs in validateBrief`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects duplicate crux ids and non-array crux refs in validateBrief" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1101-validate-crux-skips-non-array-refs-and-dup-ids` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-core.ts a/packages/bizsim-pack/src/lib/brief-core.ts
index 8b90763d..3ea0dc16 100644
--- b/packages/bizsim-pack/src/lib/brief-core.ts
+++ a/packages/bizsim-pack/src/lib/brief-core.ts
@@ -285,14 +285,10 @@ function validateCriteria(criteria: Record<string, unknown>, runType: string, fa
 function validateCrux(crux: readonly unknown[], runType: string, fail: FailFn): void {
   if (crux.length === 0) fail('crux', 'needs at least one item')
   const claims = new Set<string>()
-  const ids = new Set<string>()
   for (const [index, item] of crux.entries()) {
     const where = `crux[${index}]`
     if (!isRecord(item)) { fail(where, 'must be an object'); continue }
     for (const key of ['id', 'claim', 'why', 'status']) if (!text(item[key])) fail(`${where}.${key}`, 'is required')
-    const id = text(item.id)
-    if (id && ids.has(id)) fail(`${where}.id`, `repeats ${id}`)
-    if (id) ids.add(id)
     if (typeof item.status !== 'string' || !(CRUX_STATUSES as readonly string[]).includes(item.status)) {
       fail(`${where}.status`, `must be ${CRUX_STATUSES.join('|')}`)
     }
@@ -316,9 +312,6 @@ function validateCrux(crux: readonly unknown[], runType: string, fail: FailFn):
       }
     }
     const rawRefs = item.refs
-    if (rawRefs !== undefined && rawRefs !== null && !Array.isArray(rawRefs)) {
-      fail(`${where}.refs`, 'must be an array')
-    }
     const validRefs = Array.isArray(rawRefs)
       ? rawRefs.filter(r => typeof r === 'string' && r.trim() !== '')
       : []
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts` (`validateCrux`)
- 来源：Round 7 Hunter #3。
