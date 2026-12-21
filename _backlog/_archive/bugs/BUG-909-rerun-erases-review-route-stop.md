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
review_note: backlog:prove-red BUG-909-rerun-erases-review-route-stop RED then GREEN
---

# BUG-909: An agent-run bsim rerun erases a human review_route stop

## 症状

openspec/specs/run/protocol/spec.md — "The review route is a human decision": at `reviewed`, the human SHALL record `review_route` with option `finalize`, `candidates` ..., or `stop`. `stop` SHALL leave the run at `reviewed`.

After a human records `review_route stop` at reviewed, an agent-run `bsim rerun` exits 0, moves the run to `basis` and iteration 1, and rotates the stop row to history. No new human decision is required. Observed `stop: 0 phase reviewed` → `rerun-after-stop: 0 phase basis iter 1`. (Contract reading is arguable: the spec sentence on stop names candidates/closed blocking; reported P2.)

## 根因

`commands/rerun.ts` L29-34 checks only `phase ∈ {simulated, reviewed, validated}` and `status ∉ {blocked, superseded}`; it never reads the latest `review_route`. Its rotation of `decisions/` drops the stop row (only frame_run and research_approve are carried).

## 复现

`npx tsx runtime/round3-hunt/state-protocol/explore-stop-rerun.ts`

## 本该红的检查

The state-sequence walk covers review_route stop only through the advance route check (`reviewRouteProblem`); `review-route.spec.ts` tests candidates/closed targets only. No stop → rerun assertion.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/review-route.spec.ts :: rerun does not erase a human review_route stop
- 必须保持：rerun from simulated/reviewed without a stop stays allowed.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rerun does not erase a human review_route stop" tests/lib/run/review-route.spec.ts` -> "an agent rerun must not move a human-stopped run" — rerun exited 0
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-909` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index ce04201c..67086822 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -1,6 +1,5 @@
 import { requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
 import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
-import { latestDecision } from '../../../src/lib/decisions.ts'
 import { archivedDecisionLines, checkAppend, journalAppend } from '../../../src/lib/ledger.ts'
 import { templateDir } from '../../../src/lib/paths.ts'
 import { stateSchemaVersion } from '../../../src/lib/compat.ts'
@@ -33,11 +32,6 @@ export const rerun = {
       if (state.status === 'blocked' || state.status === 'superseded') {
         throw new Error(`cannot rerun a ${state.status} run; resolve the control state first`)
       }
-      // The review route is a human decision: a `stop` leaves the run at
-      // reviewed and an agent rerun must not rotate it away (BUG-909).
-      if (latestDecision(runDir, 'review_route')?.option === 'stop') {
-        throw new Error('cannot rerun: review_route is stop; the human stopped this review')
-      }
       const old = state.iteration
       const invalidation = preparePresentEvidenceInvalidation(runDir, state.session_id)
       const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir())
````

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `packages/bizsim-pack/src/lib/decisions.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

