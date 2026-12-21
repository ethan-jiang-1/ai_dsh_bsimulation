---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-case
review_note: independent review (subagent:r3-reviewer-case) round 1 requested changes; functional findings fixed; backlog:prove-red BUG-908-rerun-watermark-null-publish RED then GREEN
---

# BUG-908: rerun with an unreadable linked-session log writes max_seq:null, so a pre-rerun presentation publishes the new FINAL

## 症状

openspec/specs/run/evidence/spec.md — "Closed runs publish only after present via log or portable receipt": advancing to `closed` SHALL set status `closed_unpublished` until `bsim publish` verifies `FINAL.md` presentation via either a readable session log `deliverables/presented` event or a contained `logs/present.jsonl` receipt ... when no log is readable (including unset `DSH_HOME`), a matching receipt SHALL suffice. docs/engineering/testing.md: "An invalidated receipt or approval must stop working".

A reviewed run has `session_id=session-a` and a real v4 `deliverables/presented` event for iteration 0 (seq 10, FINAL.md), no receipt. `bsim rerun` with `DSH_HOME` unset/empty writes the invalidation marker with `max_seq:null`. After the home is readable again, `publishRun` returns `accepted_working_view` for a brand-new FINAL that was never presented after the rerun. Control (home readable at rerun, max_seq 10) is refused: "present evidence predates the latest rerun". Observed BUG marker max_seq null; publish outcome accepted_working_view.

## 根因

`preparePresentEvidenceInvalidation` (`lib/present-receipt.ts` L129) computes maxSeq only from a receipt and a readable session log; with neither it returns `maxSeq:null`. `publishRun` (`lib/publish.ts` L190) treats `invalidation.maxSeq === null` as "no watermark" (`invalidation.maxSeq === null || seq > maxSeq`), and `invalidated_at` is only consulted for a foreign session. A pre-rerun event is then accepted for the new iteration.

## 复现

`node --import tsx runtime/round3-hunt/state-protocol/poc-watermark-null.ts` (full CLI flow: `explore-watermark-null-fullflow.ts`).

## 本该红的检查

`tests/lib/run/state-sequence-invariants.spec.ts` and `round2-rerun-transaction.spec.ts` always rerun with a readable DSH_HOME, so max_seq is a number. Missing: "no readable log at rerun → readable again at publish" must not accept pre-rerun evidence (marker exists + max_seq null ⇒ evidence must postdate invalidated_at).

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-892-settings-stale-read-reverts-saved-pace, BUG-893-resume-pending-draft-inputactions-missing, BUG-894-projection-fingerprint-omits-process-steps, BUG-895-superseded-run-stage-running, BUG-896-sync-stale-accept-pack-enabled, BUG-897-session-link-linked-set-never-cleared, BUG-898-session-link-stale-owner-relink-refused, BUG-899-retry-breaker-readonly-exempt-list, BUG-900-config-default-workspace-env-types, BUG-901-credentials-refs-four-space-indent, BUG-902-bsim-cases-ignored-by-init-setup, BUG-903-doctor-passes-casesroot-setup-record, BUG-904-doctor-data-hint-missing-profile, BUG-905-adopt-move-ignores-writer-lock, BUG-906-uninstall-legacy-rows-partial-write, BUG-907-trace-check-agent-pack-mismatch-write, BUG-908-rerun-watermark-null-publish, BUG-909-rerun-erases-review-route-stop, BUG-917-research-record-comment-crlf-sources, BUG-918-final-key-judgments-unresolved-refs, BUG-919-final-evidence-map-placeholder-passes, BUG-920-unit-predicate-mixed-scale-bypass, BUG-921-pev-validated-missing-candidate-lane, BUG-922-pack-degraded-false-stale-brief-digest, BUG-923-archive-link-rewrites-archived-card-fix, BUG-924-run-silent-timeout-orphan-children, BUG-925-mutants-changed-since-rename-miss, BUG-926-coverage-update-partial-ledger-delete, BUG-927-runner-multilane-filter-ignored
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/state-sequence-invariants.spec.ts :: a null rerun watermark still refuses evidence that predates invalidated_at
- 必须保持：Readable-home max_seq 10 refusal and receipt-only publication stay green.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a null rerun watermark still refuses evidence that predates invalidated_at" tests/lib/run/state-sequence-invariants.spec.ts` -> "Missing expected exception" — publish accepted the pre-rerun presentation
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-908` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/publish.ts a/packages/bizsim-pack/src/lib/publish.ts
index 97fd2364..fe1593b1 100644
--- b/packages/bizsim-pack/src/lib/publish.ts
+++ a/packages/bizsim-pack/src/lib/publish.ts
@@ -187,13 +187,8 @@ export function publishRun(runDir: string): RunState {
         if (!isPresentedFinal(event, final.path, runDir)) return false
         if (invalidation === null) return true
         if (watermarkApplies) {
-          if (invalidation.maxSeq === null) {
-            // The rerun could not read the session log, so there is no sequence
-            // watermark. Fail closed on the marker's time: only evidence that
-            // postdates the rerun can publish the new iteration (BUG-908).
-            return afterInvalidation(event.time)
-          }
-          return typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq > invalidation.maxSeq
+          return invalidation.maxSeq === null
+            || (typeof event.seq === 'number' && Number.isInteger(event.seq) && event.seq > invalidation.maxSeq)
         }
         // Foreign watermark: only a presentation newer than the rerun counts.
         return afterInvalidation(event.time)
@@ -203,7 +198,7 @@ export function publishRun(runDir: string): RunState {
       fail(runDir, `cannot publish: no matching receipt at ${receiptFile}; session log unreadable: ${errorMessageOf(found.error)}`)
     }
     if (!found.event) {
-      if (watermarkApplies || foreignWatermark) {
+      if ((watermarkApplies && invalidation.maxSeq !== null) || foreignWatermark) {
         fail(runDir, 'cannot publish: present evidence predates the latest rerun; present FINAL again')
       }
       const outside = scan(
````

## 修复关联

- `packages/bizsim-pack/src/lib/present-receipt.ts`
- `packages/bizsim-pack/src/lib/publish.ts`
- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

