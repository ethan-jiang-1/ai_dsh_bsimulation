# Proposal: v14-receipt-and-trace-hardening

## Why

Acceptance review on Issue `03` (`human-ask-receipts-v14` + `independent-review-tamper-audit`) reproduced three concrete defense bypasses on `v14+`:
1. **Opening-turn bypass**: Lead skills call `bsim decide` without `--call-id`; because `scanSessionForAskEvidence` accepted any historical `source.kind === 'user'` message, a user's opening BP prompt could satisfy every checkpoint (`frame_run`, `basis_authorize`, `review_route`) even when `ask_user_question` timed out `pending` or was skipped.
2. **Single-receipt reuse**: when `--call-id` was omitted, `verifyHumanDecisionProof` did not exclude `call_id`s already consumed by earlier confirmed decisions in `DECISIONS.md`, and `verifyRecordedHumanDecisions` did not reject duplicate consumption across distinct decisions.
3. **Non-panelist verdict ghostwriting & missing attribution**: `checkV14TraceIntegrity` audited Lead and completed `panelist` children only, so `analyst`/`critic`/`validator`/unknown children could write all `panel/verdicts/*.json` files while idle panelists passed `checkTrace` with `ok: true`.

In addition, `installAskReceipts` had only been verified with a hand-rolled mock emitter rather than a real DSH `AgentLoop`.

## 可观察断言

- 入口: `bsim decide --owner human` (omitted or explicit `--call-id`), `bsim check --gate trace`, and `bizsim-host` `installAskReceipts` under real DSH `AgentLoop`
- 看到: `v14+` enforces single-use `ask_receipt` `call_id`s across distinct confirmed decisions (preserving idempotent retries with matching `--call-id`); `proof=user_turn` stamps `turn_seq=<n>` and accepts only an unconsumed genuine `source.kind === 'user'` message strictly after a prior `assistant/message` or `ask_user_question` and after any unresolved `pending`/skipped ask; `checkTrace` audits Lead plus every non-panelist child and every available `panelist`, attributes every on-disk verdict file to a completed `panelist`, and rejects duplicate `call_id`/`turn_seq` consumption; real DSH `AgentLoop` test proves `0600` receipt capture, H0 pre-case buffer flush on bind, pending/skip filtering, deferred `user-question-reply`, and write-egress denial
- 反例: opening BP prompt satisfies `frame_run`/`basis_authorize`/`review_route`; pending or skipped `ask_user_question` bypassed by earlier user message; one H0 `call_id` reused across multiple checkpoints; `analyst` writes `panel/verdicts/*.json` or an on-disk verdict file has no writing completed `panelist` child and still passes `checkTrace`

## What Changes

- Harden `packages/bizsim-pack/src/lib/ask-receipt.ts`:
  - Track `eventSeq` (falling back to 1-based ordinal), `hasPriorAssistantOrAsk`, `unresolvedAskSeqByCallId` / `maxUnresolvedAskSeq`, and `eligibleUserTurnSeqs` in `scanSessionForAskEvidence`.
  - Enforce single-use `call_id` and `turn_seq` consumption across confirmed decisions in `verifyHumanDecisionProof` (returning `turnSeq` on `user_turn`) and `verifyRecordedHumanDecisions` (validating uniqueness and post-prompt provenance).
- Update `packages/bizsim-pack/src/lib/ledger.ts#appendDecision` to record machine-first `turn_seq=<n>` on `v14+` `proof=user_turn` rows ahead of user notes.
- Harden `packages/bizsim-pack/src/lib/gates/trace.ts#checkV14TraceIntegrity`:
  - Audit all available non-panelist child sessions for verdict writes (`analyst`/`critic`/`validator`/unknown).
  - Audit all available `panelist` children (not only completed ones) and require every on-disk `panel/verdicts/*.json` file to be attributable to at least one completed `panelist` child session.
- Add real DSH `AgentLoop` integration test in `tests/lib/host/dsh-agent-loop-host.spec.ts` covering `installAskReceipts` end-to-end (plus fix `packages/bizsim-pack/src/host/ask-receipts.ts` if uncovered).
- Expand `tests/lib/run/human-ask-receipts-v14.e2e.ts` and `tests/lib/gates/review-tamper-audit-v14.spec.ts` to lock down all 3 bypasses permanently.
- 明确不做：不改 `vendor/dsh/`，不向 DSH 日志写自定义事件，不修改 `SKILL.md` frontmatter 或强制要求技能传 `--call-id`，不破坏 `v7–v13` 兼容性或 `R-021` 离线回执发布。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/protocol`: `v14+` single-use `ask_receipt` `call_id` consumption across distinct decisions and post-prompt, post-unresolved-ask, single-use `proof=user_turn; turn_seq=<n>`.
- `run/gates`: `v14+` `checkTrace` enforces unique `call_id`/`turn_seq` human proof reconciliation, audits Lead plus all non-panelist and panelist children, and attributes every on-disk verdict file to a completed `panelist` child.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/ask-receipt.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts` (and `src/host/ask-receipts.ts` only if real `AgentLoop` exposes a binding bug).
- Compatibility: `v7–v13` cases stay exempt (`R-028`); idempotent `bsim decide --call-id <X>` retries continue returning the original `DEC-*` row.
- Acceptance: L0/L1 full parallel verification (`pnpm verify --strict-warnings`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`) + independent read-only audit + Issue `03` closeout with `review: user`.

## Decomposition

- source_issue: `2026-12-26-03-human-receipts-and-review-audit-v14`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: closes the 3 post-audit defense bypasses found during human acceptance review of Changes 1/2 and 2/2, plus adds real DSH `AgentLoop` proof for `installAskReceipts`.
- not_split_because: all three fixes tighten the same `v14` human-proof and verdict-attribution trust contract consumed by `checkTrace`.
- landing_order: human-ask-receipts-v14 → independent-review-tamper-audit → v14-receipt-and-trace-hardening

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ask-receipt.ts` + `packages/bizsim-pack/src/lib/gates/trace.ts`
- seam: protocol
- bounded question: how to make omitted-`--call-id` `v14+` decisions fail closed on opening/stale/pending turns and consumed receipts while attributing every on-disk verdict file to an independent `panelist` child without changing `vendor/dsh/`.
- adjacent contracts: `run/protocol`, `run/gates`, `platform/host-runtime` (exercised in real DSH `AgentLoop` test)
- evidence seam: `tests/lib/run/human-ask-receipts-v14.e2e.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`
- not in scope: `vendor/dsh/`, `SKILL.md` edits, client UI (Issue `06`), `panel/brief.md` anti-anchoring (Issue `04`)
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-26
- decision: approved
- conditions: Approved under Option 1 on 2026-12-26 ("好, 走你的推荐方案吧, 就是尽量优化推进的速度") to close the 3 acceptance-review bypasses, add a real DSH AgentLoop ask-receipt test, run clean full verification, and close Issue 03 with review: user.
- rejected_impact: R-001, R-006, R-021, R-023, R-028

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/ask-receipt.ts` + `packages/bizsim-pack/src/lib/gates/trace.ts`
- discovery entry: `bsim decide --owner human` / `bsim check --gate trace`
- earliest capture layer: `tests/lib/run/human-ask-receipts-v14.e2e.ts`, `tests/lib/gates/review-tamper-audit-v14.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`
