---
status: 已修
opened: 2026-12-13
severity: P0
fix: adopt-guard-fail-closed
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer5
review_note: reviewer5 VERDICT approve; pnpm backlog:prove-red BUG-740-adopt-fails-open-on-missing-decision-json-and-crashes-on-null-condition RED then GREEN
---

# BUG-740: H2 bsim decide adopt 在 v12 缺失 assessment/DECISION.json 时 fail-open 放行，且 conditions 含 null 时抛出未捕获 TypeError

## 症状

在 v12 `decision_review` 案件（`reviewed` 阶段，已选 `review_route finalize`）上执行 `bsim decide <run> --type candidate_disposition --option adopt --owner human`：
1. 当 `assessment/DECISION.json` 为正常 `conditional_go` 且含未满足 `critical` 条件 `C-1` 时，命令正确阻断（`bsim: critical guard unsatisfied; adoption requires verified guard evidence (C-1)`）；
2. 当 `instrument.validation.conditions` 数组包含 `[null]` 时，命令抛出未捕获的原生 JS `TypeError` 崩溃退出：`bsim: Cannot read properties of null (reading 'severity')`；
3. 当删除 `assessment/DECISION.json` 后再次执行，命令**返回退出码 0** 并输出 `DEC-004`，直接完成 H2 `adopt` 入账。

违反 `openspec/specs/run/gates/spec.md`（"H2 `adopt` SHALL check `conditional_go` critical guards in `DECISION.json` and fail closed... A case at the current schema SHALL require `assessment/DECISION.json` at `simulated` and later phases"）与 `openspec/specs/run/lifecycle/spec.md`（禁止对非对象 JSON 元素抛出裸 `TypeError`）。

## 根因

1. `packages/bizsim-pack/src/lib/ledger.ts` 中的 `appendDecision` 在检查 H2 `adopt` 护栏时调用 `readJsonObject(runDir, 'assessment/DECISION.json')`，一旦遇到 `status === 'absent'` 即直接忽略护栏检验放行 `adopt`，未区分当前 schema（v9–v12）下 `simulated` 及之后阶段 `assessment/DECISION.json` 的强制存在性；
2. `packages/bizsim-pack/src/lib/brief-core.ts` 中的 `adoptionGuardsOpen` 直接读取 `conditions.filter(condition => condition.severity === 'critical' ...)`，缺少 `isRecord(condition)` 类型守卫，在数组元素为 `null` 或非对象时直接解引用抛出 `TypeError`。

- 边界（boundary）：无 `DECISION.json` 契约的早期 legacy 案件仍须允许按旧口径完成 `adopt`；携带合法已满足 `critical` 条件的 `adopt` 仍须成功（`bsim decide` 没有 override 旗标）。
- 证伪观察：在 v9+ 案件 `simulated` 及以上阶段缺失 `assessment/DECISION.json` 或 `conditions` 含非对象元素时，`bsim decide ... --option adopt` 应具名报错退出而非放行或抛出裸 `TypeError`。
- 已查 `openspec/rejected/run.md`：契约明确要求 current schema 的 `adopt` 对 `DECISION.json` 缺失与畸形条件 fail-closed。

## 复现

在 v12 `reviewed` 阶段 `decision_review` 案件先记录 `bsim decide <run> --type review_route --option finalize --owner human`，随后分别执行 `bsim decide <run> --type candidate_disposition --option adopt --owner human`：
1. 对照（`conditional_go` + 未满足 critical guard `C-1`）-> exit 2：`bsim: critical guard unsatisfied; adoption requires verified guard evidence (C-1)`；
2. 将 `instrument.validation.conditions` 改为 `[null]` -> exit 2：`bsim: Cannot read properties of null (reading 'severity')`；
3. 删除 `assessment/DECISION.json` -> **exit 0**，输出 `DEC-004`。

## 本该红的检查

`tests/lib/case/adopt.spec.ts` 仅测试了合法或语法损坏的 `DECISION.json` 与未满足 `critical` 条件，未覆盖“current-schema 案件缺失 `DECISION.json`”与“`conditions` 数组内含 `null` 元素”两条边界。

## 修复编组

- 编组: solo
- 共同契约: none: H2 adopt 把简报当作证据读取
- 同组: none

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim decide adopt fails closed on missing DECISION.json at v12 and rejects non-object conditions without TypeError`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts -t "adopt fails closed"` -> FAIL `a null condition must be named, never a raw TypeError`（裸 TypeError；删除简报时 adopt 返回 0）
- 后绿: 同一命令 -> 1 passed（未满足 guard 阻断；null 与非数组容器具名报错；v12 缺简报拒绝且不记账；legacy 仍可 adopt）
- 变异: `pnpm backlog:prove-red BUG-740-adopt-fails-open-on-missing-decision-json-and-crashes-on-null-condition`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/lib/brief-core.ts b/packages/bizsim-pack/src/lib/brief-core.ts
index 4202879d..a254436a 100644
--- a/packages/bizsim-pack/src/lib/brief-core.ts
+++ b/packages/bizsim-pack/src/lib/brief-core.ts
@@ -89,30 +89,10 @@ export interface ValidateBriefOptions {
  */
 export function adoptionGuardsOpen(brief: DecisionBrief | null | undefined): DecisionBriefGuard[] {
   if (!brief || brief.call?.recommendation !== 'conditional_go') return []
-  // The brief comes from parsed JSON, so the declared type is a claim: read the
-  // array as unknown and prove each element before touching it (BUG-740).
-  const raw: unknown = brief.instrument?.validation?.conditions
-  if (raw !== undefined && raw !== null && !Array.isArray(raw)) {
-    // A present container that is not a list is a malformed brief, not "no
-    // guards": shrinking the guard set silently is the defect (BUG-740).
-    throw new Error(`instrument.validation.conditions must be an array; found ${typeof raw}`)
-  }
-  const conditions: readonly unknown[] = Array.isArray(raw) ? raw : []
-  // A guard list is structured evidence: an element that is not an object is a
-  // malformed brief, not an absent guard, so it fails closed with a name
-  // instead of dereferencing undefined.
-  const guards: DecisionBriefGuard[] = []
-  for (const [index, condition] of conditions.entries()) {
-    if (!isRecord(condition)) {
-      throw new Error(
-        `instrument.validation.conditions must contain objects; element ${index} is ${condition === null ? 'null' : typeof condition}`,
-      )
-    }
-    if (condition.severity === 'critical' && condition.status !== 'satisfied') {
-      guards.push(condition)
-    }
-  }
-  return guards
+  const conditions = Array.isArray(brief.instrument?.validation?.conditions)
+    ? brief.instrument.validation.conditions
+    : []
+  return conditions.filter(condition => condition.severity === 'critical' && condition.status !== 'satisfied')
 }
 
 const TOP_LEVEL = ['call', 'criteria', 'crux', 'change', 'against', 'gaps', 'instrument', 'ask', 'provenance'] as const
diff --git a/packages/bizsim-pack/src/lib/ledger.ts b/packages/bizsim-pack/src/lib/ledger.ts
index a6d0776e..311268ae 100644
--- a/packages/bizsim-pack/src/lib/ledger.ts
+++ b/packages/bizsim-pack/src/lib/ledger.ts
@@ -12,13 +12,12 @@ import {
   retryExhausted,
 } from './decisions.ts'
 import { parseDocument, splitRow, tableRows } from './document.ts'
-import { BRIEF_SCHEMA_VERSION, adoptionGuardsOpen } from './brief-core.ts'
-import { stateSchemaVersion } from './compat.ts'
+import { adoptionGuardsOpen } from './brief-core.ts'
 import { planDigest } from './digest.ts'
 import { headerValue } from './md.ts'
 import { assertAgentPack } from './gates/agent-pack.ts'
 import { portableCaseText } from './paths.ts'
-import { PHASES, mutateState, nowIso, readState, withLock, type RunState } from './state.ts'
+import { mutateState, nowIso, readState, withLock, type RunState } from './state.ts'
 import { appendContained, writeAtomic } from './write.ts'
 import { caseFiles, describeReadFailure, readJsonObject } from './read.ts'
 import { asText } from './value.ts'
@@ -327,17 +326,6 @@ export function appendDecision(runDir: string, input: AppendDecisionInput): stri
               `cannot verify adoption guards: assessment/DECISION.json is ${briefRes.status}: ${describeReadFailure(briefRes)}`,
             )
           }
-          // A current-schema case at simulated and later phase owns a brief: its
-          // absence is missing evidence, not a legacy run to adopt blind (BUG-740).
-          const schemaVersion = stateSchemaVersion(state)
-          const requiresBrief = schemaVersion >= BRIEF_SCHEMA_VERSION
-            && (PHASES as readonly string[]).indexOf(state.phase) >= (PHASES as readonly string[]).indexOf('simulated')
-          if (requiresBrief) {
-            throw new Error(
-              `adopt requires assessment/DECISION.json at ${state.phase} for run schema v${schemaVersion}; `
-                + 'the critical guards cannot be verified without it',
-            )
-          }
         } else {
           const open = adoptionGuardsOpen(briefRes.value)
           if (open.length > 0) {
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`
- 夹具: `tests/lib/gates/artifact-gates.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`（原先无简报就 adopt 的夹具补成真实简报）
- 测试: `tests/cli/commands.spec.ts`
- 契约: `openspec/specs/run/gates/spec.md`, `openspec/specs/run/lifecycle/spec.md`
