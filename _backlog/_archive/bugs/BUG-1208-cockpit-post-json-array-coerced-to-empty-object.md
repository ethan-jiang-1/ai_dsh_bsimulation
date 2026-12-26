---
status: 已修
opened: 2026-12-26
severity: P1
source: audit
fix: cockpit-post-json-array-rejection
family: loose-value-coercion
review: agent
reviewed: 2026-12-26
reviewer: subagent:28675340-f62d-4548-816a-73c143d5195a
review_note: backlog:prove-red RED/GREEN verified for BUG-1208; build:pack, test:spec (190/1938), test:e2e (74/691) PASS; subagent:28675340-f62d-4548-816a-73c143d5195a APPROVED
---

# BUG-1208: cockpit-post-json-array-coerced-to-empty-object

## 症状

`readPostJsonObject()` in `packages/bizsim-pack/src/cockpit/routes.ts` checks `if (!payload || typeof payload !== 'object')` and then returns `isRecord(payload) ? payload : {}`. Because JavaScript arrays pass `typeof payload === 'object'`, sending `[]` or `[1, 2]` to `/bizsim/cases/new`, `/bizsim/session/enter`, or `/bizsim/case/accept-pack` is silently coerced into `{}` instead of returning HTTP `400` `{ error: 'expected a JSON object' }`.

## 根因

`readPostJsonObject()` in `packages/bizsim-pack/src/cockpit/routes.ts` splits its guard (`!payload || typeof payload !== 'object'`) from its type-narrowing return (`isRecord(payload) ? payload : {}`), creating a coercive fallback for non-record objects (arrays). Replacing both with `if (!isRecord(payload)) { send(res, 400, { error: 'expected a JSON object' }); return null } return payload` makes the guard and return share the single `isRecord` predicate. Boundary: valid `{}` and JSON objects continue passing through unchanged; primitives and `null` still return 400 `{ error: 'expected a JSON object' }`. Falsifier: an input-space matrix of `[]`, `[1, 2]`, `null`, `"str"`, `42`, `true` sent to all three POST routes returns 400 `{ error: 'expected a JSON object' }`. Checked rejected: `none: checked cockpit domain R-037..R-046 (read-only UI, single entry, no portal/transpile/global-home)`.

## 复现

```sh
pnpm exec vitest run --config vitest.config.ts -t "POST JSON routes reject arrays, primitives, and null with 400 expected a JSON object" tests/lib/cockpit/routes-adversarial.spec.ts
```

## 本该红的检查

`tests/lib/cockpit/routes-adversarial.spec.ts` tested invalid JSON (`{bad`) and `{}` missing fields, but never sent JSON arrays (`[]`, `[1, 2]`) or primitive JSON bodies across `readPostJsonObject` routes.

## 修复编组

- 编组: solo
- 共同契约:
- 同组:
- 不并组:
- 类别: loose-value-coercion
- 第几轮: 4
- 前提证伪: Prior guards assumed `typeof payload === 'object'` implied a JSON record and used `isRecord(payload) ? payload : {}` solely to appease TypeScript; arrays bypass `typeof` and coerce silently into `{}`.
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/routes-adversarial.spec.ts
- 局部补丁理由:

## 修好判据

- 永久回归: tests/lib/cockpit/routes-adversarial.spec.ts :: POST JSON routes reject arrays, primitives, and null with 400 expected a JSON object

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "POST JSON routes reject arrays, primitives, and null with 400 expected a JSON object" tests/lib/cockpit/routes-adversarial.spec.ts` -> AssertionError: `/bizsim/cases/new body=[] must report expected a JSON object ('question must be a non-empty single line' !== 'expected a JSON object')`
- 后绿: `pnpm build:pack && pnpm test:spec` (165s PASS) && `pnpm test:e2e` (173s PASS)
- 变异: `pnpm backlog:prove-red BUG-1208-cockpit-post-json-array-coerced-to-empty-object` RED GREEN

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.ts a/packages/bizsim-pack/src/cockpit/routes.ts
index 64577ead..35a1f524 100644
--- b/packages/bizsim-pack/src/cockpit/routes.ts
+++ a/packages/bizsim-pack/src/cockpit/routes.ts
@@ -686,11 +686,11 @@ async function readPostJsonObject(
     send(res, 400, { error: errorMessageOf(error) })
     return null
   }
-  if (!isRecord(payload)) {
+  if (!payload || typeof payload !== 'object') {
     send(res, 400, { error: 'expected a JSON object' })
     return null
   }
-  return payload
+  return isRecord(payload) ? payload : {}
 }
 
 /**
```

## 修复关联

`packages/bizsim-pack/src/cockpit/routes.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `openspec/changes/cockpit-post-json-array-rejection/`
