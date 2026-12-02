---
status: 已修
opened: 2026-12-02
severity: P2
fix: navigation-decision-authority
review: agent
reviewed: 2026-12-03
reviewer: subagent:bc6ed694-5d09-4589-bf30-54af4f5ae629
review_note: independent review PASS; backlog:prove-red BUG-357-navigation-rederives-decision-advice RED then GREEN
---

# BUG-357: bsim status advice re-derives decision acceptance, so it can tell a human to record a decision the writer refuses

## 症状

- **实际输出**：在已 `blocked` 的案件上，`bsim status` / `CURRENT.md`（`navigation.mjs::nextAction`）输出 `Record block_disposition block|resume|supersede.`，诱导用户记录被写者立刻拒绝的 `block`（`run is already blocked`）；在 `decision_review` 且 `phase=reviewed`、`review_route=candidates` 且账本含遗留 `candidate_disposition` 的案件上，`nextAction` 输出 `H2: record candidate_disposition; write FINAL; then advance to closed.`、`phaseSkill` 返回 `deliver`、`reviewedGate` 返回 `target: 'closed'`，均与唯一写者拒绝规则冲突（`candidate_disposition on the candidates route is recorded at validated`）。
- **契约要求**：`openspec/specs/run/protocol/spec.md` §`Case compass, entry skill, and bounded entry are derived from state` 与单一写者契约要求派生导航只建议写者当前接受的决策与路由。

## 根因

**触发**：`bsim status`（→ `CURRENT.md` / compass）在一个 blocked run，或一个 candidates 路线、reviewed、H2 已记的 legacy run 上运行。

**机制**：`navigation.mjs::nextAction` 用 `state.status` / `state.phase` 的 if 链重新生成"下一步该记什么"，没有问 `ledger.mjs::decisionRejection`。两处具体的错：blocked 分支建议 `Record block_disposition block|resume|supersede`，而 writer 对 `block` 的回答是 "run is already blocked"；reviewed 分支只要 `facts.candidateDisposition` 为真就建议记 H2，而 candidates 路线在 `reviewed` 记录 H2 会被 writer 拒绝。`phaseSkill`（`:74-84`）有同一份判断。

**症状**：`bsim status` 让人执行一条 CLI 立刻拒绝的决策——与 BUG-353/337 同一契约的另一处 reader。

**边界**：`nextAction` 的 phase 文案（intake/basis/simulated/candidates/closed）不受影响；blocked 的 resume/supersede 仍须被建议。

**证伪**：反向补丁把 advice 换回 if 链，新回归必须红。

## 复现

```sh
node --test --test-name-pattern="a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed" tests/lib/run/navigation.e2e.mjs
```

## 本该红的检查

- **space**：`tests/lib/run/navigation.e2e.mjs` 未断言 blocked 案件不建议 `block_disposition block`，且第 35 行反而把 `decision_review` 在 `reviewed` + `candidates` 下带遗留 `candidateDisposition` 断言成了 `deliver`。

## 修复编组

- 编组: solo
- 共同契约: 同一份"writer 会接受什么"的谓词（`decisions.mjs::decisionRejection`，经 `ledger.mjs` 原样复出）；本卡是它的第三个 reader，落地为独立 change（不与 projection-decision-authority 合并，因为它的入口是 `bsim status` 文本而非投影）
- 同组: none
- 不并组: BUG-353/337: 同一契约，但已由 `projection-decision-authority` 落地；本卡在评审中被发现、未进那一次 diff
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/navigation.e2e.mjs :: a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed
- 边界: `nextAction` 的六个 phase 文案与 `phaseSkill` 的映射必须保持；resume/supersede 仍须被建议。

## 红绿证据

- 先红: `node --test --test-name-pattern="a blocked run never advises block_disposition block, and a candidates-route H2 is never advised at reviewed" tests/lib/run/navigation.e2e.mjs` -> FAIL (`AssertionError: actual 'Record block_disposition block|resume|supersede.' did not match /block_disposition\s+resume\|supersede/`)
- 后绿: 同一命令 -> pass (1/1); `navigation.e2e.mjs`, `module-surface.spec.mjs`, `review-route.spec.mjs`, `human-control.e2e.mjs` 34/34 pass
- 变异: `pnpm backlog:prove-red BUG-357-navigation-rederives-decision-advice`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/navigation.mjs
+++ b/packages/bizsim-pack/src/lib/navigation.mjs
@@ -1,6 +1,6 @@
 import { phaseGates } from './check.mjs';
 import path from 'node:path';
-import { DECISION_OPTIONS, comparisonSet, decisionRejection, latestDecision, retryExhausted } from './decisions.mjs';
+import { comparisonSet, latestDecision, retryExhausted } from './decisions.mjs';
 import { postureSummary } from './posture.mjs';
 import { caseFiles, finalFile } from './read.mjs';
 
@@ -64,13 +64,6 @@ export function readCompassFacts(runDir) {
   };
 }
 
-/** Options the single writer accepts for `type` in `state` with `facts`. */
-function acceptedDecisionOptions(state, type, facts = {}) {
-  return (DECISION_OPTIONS[type] ?? []).filter(
-    (option) => decisionRejection(null, state, type, option, { route: facts.reviewRoute ?? null }) === null,
-  );
-}
-
 /**
  * One entry skill for one reachable state, or null. Pure: the caller supplies
  * the state and the recorded review facts.
@@ -81,10 +74,7 @@ export function phaseSkill(state, facts = {}) {
     const route = facts.reviewRoute ?? null;
     if (route === 'finalize') return 'deliver';
     if (route === 'stop') return null;
-    if (route === 'candidates') {
-      const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0;
-      return facts.candidateDisposition && canDispose ? 'deliver' : 'candidate';
-    }
+    if (route === 'candidates') return facts.candidateDisposition ? 'deliver' : 'candidate';
     return 'synthesize';
   }
   if (state.phase === 'closed') return state.status === 'accepted_working_view' ? null : 'deliver';
@@ -106,10 +96,7 @@ export function nextAction(state, facts = {}) {
   if (facts.routeExhausted) {
     return 'The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.';
   }
-  if (state.status === 'blocked') {
-    const options = acceptedDecisionOptions(state, 'block_disposition', facts);
-    return options.length > 0 ? `Record block_disposition ${options.join('|')}.` : 'Terminal; no further action.';
-  }
+  if (state.status === 'blocked') return 'Record block_disposition block|resume|supersede.';
   if (state.status === 'superseded') return 'Terminal; no further action.';
   if (state.phase === 'intake') {
     return 'H0: fill frame/GOAL.md, write the question in RUN.md, record frame_run confirm; advance to framed.';
@@ -136,8 +123,7 @@ export function nextAction(state, facts = {}) {
     const route = facts.reviewRoute ?? null;
     if (!route) return 'Record review_route finalize|candidates|stop; load synthesize if the assessment is not written.';
     if (route === 'stop') return 'Stopped at H1; no further action.';
-    const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0;
-    if (route === 'finalize' || (facts.candidateDisposition && canDispose)) {
+    if (route === 'finalize' || facts.candidateDisposition) {
       return 'H2: record candidate_disposition; write FINAL; then advance to closed.';
     }
     return 'Select/build the candidate and run PEV-C; then advance to validated.';
@@ -172,8 +158,7 @@ export function nextGate(state) {
 function reviewedGate(state, facts = {}) {
   if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] };
   if (facts.reviewRoute === 'stop') return { target: null, gates: [] };
-  const canDispose = acceptedDecisionOptions(state, 'candidate_disposition', facts).length > 0;
-  if (facts.reviewRoute === 'finalize' || (facts.candidateDisposition && canDispose)) {
+  if (facts.reviewRoute === 'finalize' || facts.candidateDisposition) {
     return { target: 'closed', gates: phaseGates(state.run_type, 'closed') };
   }
   if (facts.reviewRoute === 'candidates') return { target: 'candidates', gates: ['review'] };
```

## 修复关联

- 修复 change：`navigation-decision-authority`
- 落地系统路径：`packages/bizsim-pack/src/lib/decisions.mjs`、`packages/bizsim-pack/src/lib/ledger.mjs`、`packages/bizsim-pack/src/lib/navigation.mjs`
- 回归测试：`tests/lib/run/navigation.e2e.mjs`、`tests/lib/run/navigation.e2e.mjs`、`tests/contracts/module-surface.spec.mjs`
- 删掉了哪份事实副本或调用者义务：删除 `navigation.mjs` 中手写的 `block|resume|supersede` 与 `reviewed` 下无条件 `candidateDisposition -> deliver/H2/closed` 判断，统一经无环的 `decisions.mjs::decisionRejection` 询问写者接受集（`ledger.mjs` 保持导出面不变）。
- 已扫同类位置（有意留外）：`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`（`:134`）与 `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`（`:68`）在 pending `BLOCK REQUEST` 提示中仍静态打印 `block_disposition block|resume|supersede`，属 CLI 反馈提示而非 `navigation.mjs` 指南针派生，不在本 solo 卡范围内。
