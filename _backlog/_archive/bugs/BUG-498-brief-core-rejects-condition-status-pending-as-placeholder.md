---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-brief-validation-and-render-safety
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on cfc6097f: condition status enum, HTML comment rejection, struct/provenance guards; 143+18 PASS + verify:fast + backlog:prove-red RED->GREEN x3
---

# BUG-498: brief-core validatePlaceholders rejects valid validation condition status 'pending' as a placeholder

## 症状

在 `assessment/DECISION.json` 的 `instrument.validation.conditions[]` 中按契约填写合法的待处理状态 `status: "pending"` 时，`validateBrief` 与 `writeBrief` 会报 `'status: placeholder value "pending"'` 拒绝通过。

## 根因

`validatePlaceholders`（`packages/bizsim-pack/src/lib/brief-core.mjs`）递归对 `DECISION.json` 内所有字符串字段调用 `isPlaceholderText`（`packages/bizsim-pack/src/lib/document.mjs`），而 `BARE_PLACEHOLDER` 将 `"pending"` 视为占位符文本，误伤了原本表达尚未履行条件的合法枚举状态 `status: "pending"`。

- Boundary：自由文本字段（如 `call.confidence_reason`、`gaps[].gap`、`condition.text`）中的 `"pending"` 占位词继续被拦截；`conditions[].status` 等结构化状态枚举字段不得按占位文本误拒。
- Falsification：若带有 `status: "pending"` 的合法 `validation.conditions` 能通过 `validateBrief` 而不返回 `'status: placeholder value "pending"'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { validateBrief } from "./packages/bizsim-pack/src/lib/brief-core.mjs";
const res = validateBrief({
  schema: "decision-brief/1",
  instrument: { validation: { conditions: [{ id: "C1", severity: "minor", text: "LOI", status: "pending", owner: "Founder", due: "2026-12-20" }] } },
}, { runType: "decision_review" });
console.log(res.errors.filter((e) => e.includes("pending")));
'
```

实测输出：`[ 'status: placeholder value "pending"' ]`。

## 本该红的检查

`tests/` 验证简报条件项时只用了 `status: "satisfied"` / `"open"`，未覆盖与 `"satisfied"` 对应的 `"pending"` 状态值。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: `artifacts/decision-brief` schema, placeholder, scalar delimiter, and provenance validation across `brief-core.mjs`, `brief-render.mjs`, and `brief-readiness.mjs`.
- 同组: BUG-498-brief-core-rejects-condition-status-pending-as-placeholder, BUG-507-brief-render-html-comment-in-decision-json-bricks-final-and-assessment, BUG-508-brief-core-accepts-object-effect-empty-against-and-stale-iteration
- 不并组: BUG-494..505 (grammar & ledger gates, already archived)

## 修好判据

- 永久回归: tests/lib/gates/brief.e2e.mjs :: validateBrief allows condition status pending while still flagging free-text pending placeholders
- 边界保持绿色: free-text `"pending"` in `call.confidence_reason` is still rejected as a placeholder.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="condition status pending" tests/lib/gates/brief.e2e.mjs` -> failed (`'status: placeholder value "pending"'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-498-brief-core-rejects-condition-status-pending-as-placeholder`

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.mjs
+++ b/packages/bizsim-pack/src/lib/brief-core.mjs
@@ -299,19 +299,12 @@ function validateProvenance(provenance, state, fail) {
 function validatePlaceholders(brief, fail) {
   // Placeholders anywhere a string is a value, and a cell equal to its key.
-  // Structured condition status enums ('pending') are not free-text placeholders.
-  const walk = (value, key, fieldPath) => {
+  const walk = (value, key) => {
     if (typeof value === 'string') {
-      const isConditionStatus = fieldPath === 'instrument.validation.conditions[].status'
-        && value.trim().toLowerCase() !== 'status';
-      if (!isConditionStatus && placeholder(value, key)) fail(key || 'value', `placeholder value "${value}"`);
+      if (placeholder(value, key)) fail(key || 'value', `placeholder value "${value}"`);
       return;
     }
-    if (Array.isArray(value)) { value.forEach((item) => walk(item, key, `${fieldPath}[]`)); return; }
-    if (isObject(value)) {
-      for (const [nestedKey, nested] of Object.entries(value)) {
-        walk(nested, nestedKey, fieldPath ? `${fieldPath}.${nestedKey}` : nestedKey);
-      }
-    }
+    if (Array.isArray(value)) { value.forEach((item) => walk(item, key)); return; }
+    if (isObject(value)) for (const [nestedKey, nested] of Object.entries(value)) walk(nested, nestedKey);
   };
-  walk(brief, '', '');
+  walk(brief, '');
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-brief-validation-and-render-safety/`
- `packages/bizsim-pack/src/lib/brief-core.mjs` (`validatePlaceholders`)
- `tests/lib/gates/brief.e2e.mjs`
