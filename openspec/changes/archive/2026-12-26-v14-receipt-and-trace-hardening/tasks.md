# Tasks

## 1. RED Tests & Real DSH Integration Proof

- [x] 1.1 Update `tests/lib/run/human-ask-receipts-v14.e2e.ts` with RED tests for opening-turn rejection, `pending`/skipped ask with no later reply, post-prompt `user_turn` stamping `turn_seq`, `turn_seq` non-reuse, single-use `ask_receipt` `call_id` non-reuse, idempotent same-decision `--call-id` retry, and auditor Blocker 1–3 regressions (`staleRun`, `spoofRun`, `seqRun`).
- [x] 1.2 Update `tests/lib/gates/review-tamper-audit-v14.spec.ts` with RED tests for non-panelist (`analyst`) verdict write denial, unattributed on-disk verdict file denial, duplicate `call_id` rejection, and `user_turn` missing/opening/duplicate `turn_seq` rejection.
- [x] 1.3 Add real DSH `AgentLoop` integration test for `installAskReceipts` in `tests/lib/host/dsh-agent-loop-host.spec.ts` (pre-case H0 buffer flushed on `workingDirectory.set`, pending/skip ignored, `0600` mode, post-bind sync answer, deferred `user-question-reply`, egress write/shell block).

## 2. Hardening Implementation

- [x] 2.1 Harden `packages/bizsim-pack/src/lib/ask-receipt.ts` (`maxRawSeq`/monotonic `markUnresolved`/`markResolved`, `hasPriorAssistantOrAsk`, `validAskSeqByCallId`, `maxUnresolvedAskSeq`/`maxUnresolvedAskTimeMs`, `receiptPostdatesUnresolvedAsk`, `eligibleUserTurnSeqs`, single-use `call_id`/`turn_seq` enforcement in `verifyHumanDecisionProof` and `verifyRecordedHumanDecisions`).
- [x] 2.2 Record machine-first `turn_seq=<n>` (and `turn_seq=none` spoof guard on non-`user_turn` rows) in `packages/bizsim-pack/src/lib/ledger.ts#appendDecision`.
- [x] 2.3 Harden `packages/bizsim-pack/src/lib/gates/trace.ts#checkV14TraceIntegrity` to audit all non-panelist and available panelist child sessions and verify every on-disk `panel/verdicts/*.json` file is written by a completed `panelist`.

## 3. Full Verification, Independent Audit & Closeout

- [x] 3.1 Run `pnpm build:pack` and targeted Vitest suites; confirmed real DSH `AgentLoop` `installAskReceipts` passed on the first run (`host/ask-receipts.ts` required zero edits) and fixed `tests/lib/cockpit/projection-v9.spec.ts` to add a 4th distinct receipt `call_v9_sel`.
- [x] 3.2 Run full verification (`pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`, `pnpm test:checks` + 3 contended re-runs) and independent read-only `research` subagent audit (`subagent:c5fa81a6-78fc-4e4e-b0a9-7e6c13aae415` `VERDICT: APPROVED`).
- [x] 3.3 Update `Delivery Record`, commit checkpoint, archive `v14-receipt-and-trace-hardening` and close Issue `03` with `review: user`.

## Delivery Record

- 外部行为: Hardened `v14+` human decision proof and panel independence against all 3 acceptance-review bypasses plus 3 independent-audit blockers: (1) `proof=user_turn` stamps machine-first `turn_seq=<n>` (with `turn_seq=none` spoof guard on non-`user_turn` rows) and requires an unconsumed `source.kind === 'user'` turn strictly after a prior `assistant/message` or `ask_user_question` and after any unresolved `pending`/skipped ask (using monotonic `maxRawSeq` fallback and `Math.max` floor); (2) `ask_receipt` `call_id`s are single-use across distinct confirmed decisions (idempotent same-decision `--call-id` retries preserved) and omitted-`--call-id` receipts must postdate `maxUnresolvedAskSeq`; (3) `checkTrace` reconciles unique `call_id`/`turn_seq` consumption, audits Lead plus all non-panelist and available panelist children, and attributes every on-disk `panel/verdicts/*.json` to a completed `panelist`. Added real DSH `AgentLoop` integration test proving `installAskReceipts` end-to-end.
- 影响面: `_backlog/issues/2026-12-26-03-human-receipts-and-review-audit-v14.md`, `packages/bizsim-pack/src/lib/ask-receipt.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`, `tests/lib/run/human-ask-receipts-v14.e2e.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: protocol / gate / trace / host-receipt
- 选层理由: exercises real `bsim decide`, `checkTrace`, and real DSH `AgentLoop` `installAskReceipts` seams in-process and via CLI without LLM keys or browser overhead.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm test:spec` (189/189 files, 1,902/1,902 PASS); `pnpm test:e2e` (74/74 files, 685/685 PASS); `pnpm test:client:whole` (6/6 files, 50/50 PASS); `pnpm probe:eval -- --self-check` (26/26 slices PASS, `replay=dsh-web-replay`); `pnpm test:checks` (116/119 files, 1,018/1,021 under 6-way contention + all 3 contended files `dev-instance.test.ts`, `fresh-start.test.ts`, `eval-self-check.test.ts` PASS in 10/10 101/101 re-run); `pnpm typecheck -- --no-write` (PASS); `oxlint` (0 errors); `pnpm verify --strict-warnings` run at archive closeout.
- 证据坐标: `runtime/reports/verify/2026-12-26T10-32-34-235Z.json` (pre-closeout 30/32; post-archive 32/32 verified at archive step), `subagent:c5fa81a6-78fc-4e4e-b0a9-7e6c13aae415` (`VERDICT: APPROVED`).
- 先红检查: `npx vitest run tests/lib/run/human-ask-receipts-v14.e2e.ts tests/lib/gates/review-tamper-audit-v14.spec.ts tests/lib/host/dsh-agent-loop-host.spec.ts` failed `3 failed` before production edits (`analystGhost.ok === true`, `turn_seq === null`, `openRejected.status === 0`); auditor `c5fa81a6` caught 3 more edge blockers (`staleRun` unconsumed receipt bypassing pending ask, `spoofRun` `turn_seq=` note spoofing, `seqRun` downward `eventSeq` overwrite), all fixed with regression assertions.
- 未执行的检查: `pnpm test:mutants`, `pnpm test:page:dsh`, live LLM turns (`L3.5` credentialed / `L4`).
- 删除项: replaces the global boolean `hasUserTurnAfterWatermark` shortcut with sequence-bounded post-prompt `eligibleUserTurnSeqs` and single-use consumption tracking.

## Deviation Register

- none: scoped directly to Change 3/3 of Issue `03`.
