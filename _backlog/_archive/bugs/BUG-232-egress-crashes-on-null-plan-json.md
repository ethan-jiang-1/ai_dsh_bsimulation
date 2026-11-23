---
status: 已修
opened: 2026-11-23
severity: P1
fix: egress-plan-json-object
review: agent
reviewed: 2026-11-24
reviewer: subagent:474e2266-97ec-4b97-a01c-17bbe6430dae
review_note: backlog:prove-red BUG-232 RED then GREEN; subagent review PASS
---

# BUG-232: hitl/egress 遇 null JSON 的 research/plan.json 抛未捕获 TypeError

## 症状

当案例的 `research/plan.json` 存在且内容为 `null`（合法 JSON 但非对象）时，调用 `webEgressDecision(runDir, 'web_fetch', { url: 'https://example.com' })` 不会返回 `{ kind: 'deny', reason: ... }`，而是直接抛出未捕获的 `TypeError: Cannot read properties of null (reading 'status')`。

违反契约（`openspec/specs/run-protocol/spec.md`）：
- `Current research is one approved, frozen batch`: `a missing/malformed plan SHALL fail closed.`
- `read-result-and-catch-linter` 契约要求通过 `readJsonObject` 拒绝 `null`/数组/标量 JSON 并返回结构化失败，禁止裸 `JSON.parse` 后直接解引用崩在运行时。

## 根因

- **trigger**：`research/plan.json` 的内容为 `null`（或其它可被 `JSON.parse` 解析的非对象 JSON 且为 `null`）。
- **mechanism**：`packages/bizsim-pack/src/hitl/egress.mjs` 在 `webEgressDecision` 中已对 `state.json` 和 `basis/sources.json` 迁入 `readJsonObject`，但读取 `research/plan.json` 仍保留了 `plan = JSON.parse(caseFiles(runDir).read(...))` 配合 `try/catch`。`JSON.parse('null')` 不抛异常而返回 `null`，随后 `if (plan.status !== 'approved')` 直接崩溃。
- **owner**：`packages/bizsim-pack/src/hitl/egress.mjs`（`webEgressDecision`）。
- **boundary**：`status: 'approved'` 且 URL 在 `plan.urls` 内的合法计划继续放行（返回 `null`）；缺失/损坏/未批准/未登记 URL/已冻结阶段均继续返回 `{ kind: 'deny', reason }`；`shellEgressDecision` 不受影响。
- **falsifier**：将 `research/plan.json` 读取改为 `readJsonObject(runDir, 'research/plan.json')`，`!planRes.ok` 时返回 `{ kind: 'deny', reason: ... }`，传入 `null` JSON 时即返回 `deny` 而不抛异常。

## 复现

```sh
# 在已初始化的 v11 quick_review 案例中写入合法 basis/sources.json（sources: []），再写入 research/plan.json 为 null
node --input-type=module -e "
import { webEgressDecision } from './packages/bizsim-pack/src/hitl/egress.mjs';
console.log(webEgressDecision('<runDir>', 'web_fetch', { url: 'https://example.com' }));
"
# 观察输出: TypeError: Cannot read properties of null (reading 'status')
# 期望输出: { kind: 'deny', reason: ... }
```

## 本该红的检查

1. **静态 Linter 面（`checks/gates/document-only.mjs`）**：`no-unchecked-json-deref` 只检单语句 `JSON.parse(...).prop`，漏掉了先赋值 `plan = JSON.parse(...)` 再访问 `plan.status` 的两步解引用；若规定核心/拦截层禁止裸 `JSON.parse` 而统一走 `readJsonObject`，静态阶段即可拦住。
2. **跨消费者矩阵面（`tests/cli/cross-consumer-dirty-home.e2e.mjs`）**：只对 `DECISION.json` 和 `basis/sources.json` 投喂了 `'null'` JSON 夹具，未对 `research/plan.json` 投喂 `'null'` 并测 `webEgressDecision(..., 'web_fetch')`。

## 修复编组

- 编组: solo
- 不并组: 同文件内的 `state.json` 与 `basis/sources.json` 已迁入 `readJsonObject`，仅 `research/plan.json` 遗留未迁。

## 修好判据

- 永久回归: `tests/cli/cross-consumer-dirty-home.e2e.mjs` :: `webEgressDecision denies null-JSON research/plan.json without throwing`
- boundary: `tests/hitl/` 与 `tests/cli/cross-consumer-dirty-home.e2e.mjs` 全绿，合法 approved plan 正常放行。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="webEgressDecision denies null-JSON research/plan.json without throwing" tests/cli/cross-consumer-dirty-home.e2e.mjs` -> fail (`TypeError: Cannot read properties of null (reading 'status')`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-232-egress-crashes-on-null-plan-json`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/hitl/egress.mjs a/packages/bizsim-pack/src/hitl/egress.mjs
index e6b35357..d14a2e9a 100644
--- b/packages/bizsim-pack/src/hitl/egress.mjs
+++ a/packages/bizsim-pack/src/hitl/egress.mjs
@@ -1,4 +1,5 @@
-import { readJsonObject } from '../lib/read.mjs';
+import path from 'node:path';
+import { caseFiles, readJsonObject } from '../lib/read.mjs';
 
 const WEB_TOOLS = new Set(['web_fetch', 'web_search']);
 const FROZEN_PHASES = ['reviewed', 'candidates', 'validated', 'closed'];
@@ -84,14 +85,12 @@ export function webEgressDecision(runDir, toolName, args = {}) {
     return { kind: 'deny', reason: `web access denied: the research batch is frozen at ${state.phase}; no fetch after H1` };
   }
 
-  const planRes = readJsonObject(runDir, 'research/plan.json');
-  if (!planRes.ok) {
-    if (planRes.status === 'absent') {
-      return { kind: 'deny', reason: 'web access denied: no approved research plan; run bsim research plan|approve first' };
-    }
-    return { kind: 'deny', reason: `web access denied: research plan is unreadable (${planRes.error.message})` };
+  let plan;
+  try {
+    plan = JSON.parse(caseFiles(runDir).read(path.join(runDir, 'research/plan.json')));
+  } catch {
+    return { kind: 'deny', reason: 'web access denied: no approved research plan; run bsim research plan|approve first' };
   }
-  const plan = planRes.value;
   if (plan.status !== 'approved') {
     return { kind: 'deny', reason: `web access denied: research plan is ${plan.status ?? 'unapproved'}, not approved` };
   }
```

## 修复关联

- 修复变更：`egress-plan-json-object`
- 涉及路径：`packages/bizsim-pack/src/hitl/egress.mjs`、`tests/cli/cross-consumer-dirty-home.e2e.mjs`
