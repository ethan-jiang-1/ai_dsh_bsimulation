---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: backlog:prove-red BUG-921-pev-validated-missing-candidate-lane RED then GREEN
---

# BUG-921: checkPev passes at validated after the candidate PEV-C lane is deleted (single-candidate path)

## 症状

openspec/specs/run/gates/spec.md — "`bsim check --gate pev` SHALL fail unless every applicable lane's newest numeric iteration records `validation_verdict: pass` … On candidate routes, every confirmed member SHALL pass for its current PLAN digest and round".

Take a decision_review through the real CLI to `validated` with single candidate C1, then delete `candidates/C1/pev/c`: `runGate(runDir,"pev").ok === true` with empty errors while `structure.ok === false ["missing candidates/C1/pev/c"]`. Observed phase=validated, active=C1, comparison_round undefined, pev before=true, after delete pev.ok=true.

## 根因

`checkPev` only adds the candidate lane for `state.active_candidate` and silently `continue`s when its directory is absent; the only "no candidate PEV-C lane" error is guarded by `state.phase === 'candidates'` (pev.ts L635-641) and the confirmed-set branch only runs when `comparison_round >= 1` (L515-518). The single-candidate route never increments comparison_round.

## 复现

`pnpm exec tsx runtime/round3-hunt/grammar-owner-pair/poc-pev-validated-missing-candidate-lane.ts`

## 本该红的检查

`tests/lib/run/run.spec.ts` "decision_review at candidates needs a candidate PEV-C lane" only tests phase candidates; not parameterized over validated/closed.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/run.spec.ts :: a validated candidate route still needs its candidate PEV-C lane
- 必须保持：Candidates-phase PEV-C requirement and normal validated PEV pass stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a validated candidate route still needs its candidate PEV-C lane" tests/lib/run/run.spec.ts` -> a validated candidate route still needs its candidate PEV-C lane (true !== false)
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-921` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index 444309c0..77a2c156 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -495,21 +495,6 @@ function comparisonRoundOf(state: RunState): number {
   return typeof state.comparison_round === 'number' && Number.isInteger(state.comparison_round) ? state.comparison_round : 0
 }
 
-/** The candidate-lane requirement a decision_review carries at candidates, validated, or closed. */
-function candidateLaneRequirementErrors(
-  state: RunState,
-  setMembers: readonly string[] | null,
-  active: string | null,
-  candidateLanes: number,
-): string[] {
-  if (state.run_type !== 'decision_review' || candidateLanes !== 0) return []
-  if (state.phase !== 'candidates' && state.phase !== 'validated' && state.phase !== 'closed') return []
-  if (setMembers) return [`decision_review at ${state.phase} needs a current-round PEV-C lane for every confirmed set member`]
-  if (active) return [`decision_review at ${state.phase} needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`]
-  if (state.phase === 'candidates') return ['decision_review at candidates needs an active candidate; select one first']
-  return []
-}
-
 /** Validate assessment and candidate PEV-A / PEV-C lanes, hooks, verdicts, and validator independence. */
 export const checkPev = withGateData(function checkPev(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
@@ -647,7 +632,13 @@ export const checkPev = withGateData(function checkPev(runDir: string): GateChec
     if (errors.length === 0 && state.run_type === 'quick_review') return { ok: true, errors, note: 'quick_review: no PEV lane required' }
     errors.push('no PEV lane with iter-* (expected PEV-A or PEV-C)')
   }
-  errors.push(...candidateLaneRequirementErrors(state, setMembers, active, candidateLanes))
+  if (state.run_type === 'decision_review' && state.phase === 'candidates' && candidateLanes === 0) {
+    errors.push(setMembers
+      ? 'decision_review at candidates needs a current-round PEV-C lane for every confirmed set member'
+      : active
+        ? `decision_review at candidates needs a candidate PEV-C lane (${CANDIDATE_PEV_PATH})`
+        : 'decision_review at candidates needs an active candidate; select one first')
+  }
   const allNotes = [...new Set(notes)]
   if (superseded.length > 0) allNotes.push(`superseded candidate lanes ignored: ${superseded.join(', ')}`)
   return {
````

## 修复关联

- `packages/bizsim-pack/src/lib/gates/pev.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

