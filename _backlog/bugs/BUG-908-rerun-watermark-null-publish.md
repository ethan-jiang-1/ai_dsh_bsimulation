---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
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

- 编组: solo
- 不并组: BUG-877/878/839 (rerun watermark family, new null-watermark path)

## 修好判据

- 永久回归: tests/lib/run/state-sequence-invariants.spec.ts :: a null rerun watermark still refuses evidence that predates invalidated_at
- 必须保持：Readable-home max_seq 10 refusal and receipt-only publication stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/present-receipt.ts`
- `packages/bizsim-pack/src/lib/publish.ts`
- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

