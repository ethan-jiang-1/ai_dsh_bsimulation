---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-state-owner-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1010-navigation-ignores-route-exhausted: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1010: navigation.ts phaseSkill() and reviewedGate() ignore facts.routeExhausted

## 症状

当 `decision_review` 案件的候选比较集重试次数耗尽（`facts.routeExhausted === true`）时，同一份派生的 `CURRENT.md` 内部出现自相矛盾的指引：
- `nextAction()` 明确提示：`The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.`
- 但 `phaseSkill()` 仍返回 `'candidate'`，且 `reviewedGate()`（及 `packages/bizsim-pack/src/lib/gates/structure.ts` 中的 `reviewedGateText`）仍生成 `candidates: review`。

## 根因

Trigger → mechanism → symptom：
- `nextAction`（`packages/bizsim-pack/src/lib/navigation.ts`）在函数顶部优先判断 `if (facts.routeExhausted)` 并返回终态阻塞提示。
- 同文件的 `phaseSkill` 和 `reviewedGate` 未检查 `facts.routeExhausted`，继续按 `reviewRoute === 'candidates'` 分支返回入口 skill 和 advance gate。
- `packages/bizsim-pack/src/lib/gates/structure.ts` 中的 `reviewedGateText` 也镜像了同一缺失。

Owner：`packages/bizsim-pack/src/lib/navigation.ts`（`phaseSkill`、`reviewedGate`、`nextAction`）与 `packages/bizsim-pack/src/lib/gates/structure.ts`（`reviewedGateText`）。

Boundary：
- `facts.routeExhausted` 为 `false` 或未设置时，`reviewed` + `candidates` 的 skill/gate 输出保持不变。
- `structure` gate 的 `CURRENT.md` `- Gate:` 校验必须与 `navigation.ts` 同步更新，避免制造新的 owner-pair 漂移。

## 复现

在隔离临时目录用真实 `initRun` 创建 `decision_review` 案件，将内存态设为 `phase: 'reviewed', status: 'human_review_needed'`，传入 `facts = { reviewRoute: 'candidates', routeExhausted: true }` 调用 `phaseSkill(st, facts)` 与 `nextAction(st, facts)`（`laneC-repro.ts` C-14）。

观察输出：

```text
C-14 OBSERVED: {
  phaseSkill: 'candidate',
  nextAction: 'The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.'
}
```

预期输出：`phaseSkill` 返回 `null`，`reviewedGate` 返回 `{ target: null, gates: [] }`，与 `nextAction` 的 terminal-blocked 语义一致。

## 本该红的检查

**缺失检查面：断言（compass 内一致性）**。重试耗尽测试仅断言了 `nextAction` 文案与决策拒绝，未同时断言同一 `facts` 下 `phaseSkill` 为 `null` 且 `Gate:` 为 `none`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/reachability.spec.ts` :: `phaseSkill and reviewedGate return terminal none when routeExhausted is true`
- boundary：未耗尽重试时 `reviewed` + `candidates` 仍返回 `candidate` 与 `candidates: review`。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/cockpit/reachability.spec.ts -t "phaseSkill and reviewedGate return terminal none when routeExhausted is true"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/cockpit/reachability.spec.ts -t "phaseSkill and reviewedGate return terminal none when routeExhausted is true"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1010-navigation-ignores-route-exhausted` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index b39c3755..ac1af1b7 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -2,7 +2,7 @@ import path from 'node:path'
 import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from '../read.ts'
 import { basisDigest } from '../digest.ts'
 import { keyLines, normalizeLines, parseDocument, unfencedText } from '../document.ts'
-import { DECISION_OPTIONS, comparisonSet, decisionRejection, latestDecision, retryExhausted } from '../decisions.ts'
+import { DECISION_OPTIONS, comparisonSet, decisionRejection, latestDecision } from '../decisions.ts'
 import { hasDecisionTypeAt } from '../ledger.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { phaseGates } from './phase-gates.ts'
@@ -90,14 +90,6 @@ function compassValue(text: string, field: string): string | null {
 /** The exact `- Gate:` text the writer derives for this state, or null when the
  * runtime branch depends on facts the compass does not carry (reviewed). */
 function reviewedGateText(state: RunState, runDir: string): string {
-  try {
-    const members = comparisonSet(runDir)
-    if (members !== null && retryExhausted(runDir, members)) {
-      return 'none (decision step; see `reference/PHASES.md`)'
-    }
-  } catch {
-    /* a malformed ledger is reported by review/structure checks */
-  }
   const reviewRoute = latestDecision(runDir, 'review_route', ['reviewed'])?.option ?? null
   const candidateDisposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])?.option ?? null
   const canDispose = (DECISION_OPTIONS.candidate_disposition ?? []).some(
diff --git b/packages/bizsim-pack/src/lib/navigation.ts a/packages/bizsim-pack/src/lib/navigation.ts
index df78118b..bd3b29f9 100644
--- b/packages/bizsim-pack/src/lib/navigation.ts
+++ a/packages/bizsim-pack/src/lib/navigation.ts
@@ -90,7 +90,7 @@ function acceptedDecisionOptions(state: RunState, type: string, facts: CompassFa
  * the state and the recorded review facts.
  */
 export function phaseSkill(state: RunState, facts: CompassFacts = {}): string | null {
-  if (state.status === 'blocked' || state.status === 'superseded' || facts.routeExhausted) return null
+  if (state.status === 'blocked' || state.status === 'superseded') return null
   if (state.phase === 'reviewed') {
     const route = facts.reviewRoute ?? null
     if (route === 'finalize') return 'deliver'
@@ -106,7 +106,7 @@ export function phaseSkill(state: RunState, facts: CompassFacts = {}): string |
 }
 
 /** True when the confirmed comparison set has used up its retry budget. */
-export function routeExhausted(runDir: string): boolean {
+function routeExhausted(runDir: string): boolean {
   const members = comparisonSet(runDir)
   return members !== null && retryExhausted(runDir, members)
 }
@@ -195,7 +195,7 @@ export function nextGate(state: RunState): CompassGateTarget {
 
 /** The gate set for a reviewed state, once its route is known. */
 function reviewedGate(state: RunState, facts: CompassFacts = {}): CompassGateTarget {
-  if (state.status === 'blocked' || state.status === 'superseded' || facts.routeExhausted) return { target: null, gates: [] }
+  if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] }
   if (facts.reviewRoute === 'stop') return { target: null, gates: [] }
   const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0
   if (facts.reviewRoute === 'finalize' || (facts.candidateDisposition && canDispose)) {
```

## 修复关联

- `packages/bizsim-pack/src/lib/navigation.ts`（`phaseSkill`、`reviewedGate`、`nextAction`）
- `packages/bizsim-pack/src/lib/gates/structure.ts`（`reviewedGateText`）
