# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (`ask-receipt.ts`, `ledger.ts`, `gates/trace.ts`) plus real DSH `AgentLoop` integration verification for passive host listener `installAskReceipts`.
- Checked rejected: `R-001` (read-only `vendor/dsh/`), `R-006` (no custom session events, passive observation only), `R-021` (no session logs copied into cases; offline receipt-only `publish` preserved), `R-023` (human sovereignty and independent review), `R-028` (`v14+` gating keeping `v7–v13` exempt).
- Root causes reproduced during Issue `03` acceptance review:
  1. `scanSessionForAskEvidence` set a boolean `hasUserTurnAfterWatermark` on any `source.kind === 'user'` message, allowing the opening BP prompt to pass every checkpoint (even after a `pending`/skipped `ask_user_question`).
  2. `verifyHumanDecisionProof` (when `--call-id` is omitted) and `verifyRecordedHumanDecisions` never checked whether a `call_id` or `user_turn` was already consumed by an earlier confirmed decision row in `DECISIONS.md`.
  3. `checkV14TraceIntegrity` only scanned Lead and completed `panelist` children for `panel/verdicts/*.json` writes and never checked that each on-disk verdict file was written by a completed `panelist`.

## Goals / Non-Goals

- Goals: eliminate all 3 bypasses cleanly with monotonic sequence/consumption invariants, keep idempotent `--call-id` retries intact, verify `installAskReceipts` inside a real DSH `AgentLoop`, and run full verification lanes before closing Issue `03`.
- Non-Goals: editing `vendor/dsh/`, rewriting Lead skills to require manual `--call-id` extraction, or altering `v7–v13` behavior.

## Decisions

1. **Sequence-bounded post-prompt `user_turn` with `turn_seq=<n>`**:
   - Assign `eventSeq` from `event.seq` (non-negative integer) or fall back to 1-based line ordinal `ordinal`.
   - Set `hasPriorAssistantOrAsk = true` upon `assistant/message` or `ask_user_question` `tool/call`.
   - Track `unresolvedAskSeqByCallId` for `ask_user_question` `tool/call` and `pending`/`skipped`/error `tool/result`; delete the entry only when a valid non-pending/non-empty answer arrives for that `callId` via `tool/result` or `user-question-reply`.
   - Only genuine `source.kind === 'user'` messages with `hasPriorAssistantOrAsk === true` and not before `invalidation` enter `eligibleUserTurnSeqs`.
   - Floor check when selecting a fresh `user_turn`: `floorSeq = Math.max(maxConsumedTurnSeq, scan.maxUnresolvedAskSeq ?? -1)`; require `seq > floorSeq && !consumedTurnSeqs.has(seq)`.
   - Record machine-first `turn_seq=<n>` in `DECISIONS.md` note on `v14+` `proof=user_turn` rows ahead of user text so note spoofing cannot shadow it.
2. **Single-use consumption across distinct confirmed decisions**:
   - `verifyHumanDecisionProof` excludes `call_id`s already recorded on confirmed rows in `DECISIONS.md` (both for omitted `--call-id` selection and explicit `--call-id` defense-in-depth, while `findIdempotentDecision` still runs first for exact same-decision retries).
   - `verifyRecordedHumanDecisions` enforces unique `call_id` (`proof=ask_receipt`) and unique integer `turn_seq` (`proof=user_turn`) across confirmed `owner=user` rows, and validates every `turn_seq` is present in `scan.eligibleUserTurnSeqs`.
3. **All-child tamper audit and per-file verdict attribution**:
   - `checkV14TraceIntegrity` scans Lead plus every available non-panelist child (`analyst`, `critic`, `validator`, unknown) for `panel/verdicts/*.json` writes, failing closed naming role and file.
   - Scans every available `panelist` child (not only completed ones) so an aborted/incomplete seat writing multiple verdicts is caught too.
   - When `panel/verdicts/*.json` files exist on disk, requires each file to have `>= 1` writing completed `panelist` child session (keeping `trace.spec.ts` fixtures with 0 on-disk verdict files passing).

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `verifyHumanDecisionProof` (`user_turn`) | opening prompt alone fails closed | non-integer `turn_seq` rejected in trace | `v7–v13` exempt; `--owner operator` unaffected | requires unconsumed post-prompt `user/message` strictly after `maxConsumedTurnSeq` and `maxUnresolvedAskSeq` | scoped to `state.session_id` and per-iteration invalidation watermark | succeeds once human replies after prompt/pending ask |
| `verifyHumanDecisionProof` (`ask_receipt`) | rejects when all receipts are consumed | corrupt `asks.jsonl` row skipped; corrupt `asks.invalidated.json` fails closed | `v7–v13` exempt | each `call_id` consumed by at most one distinct confirmed decision | scoped to `state.session_id` | exact idempotent retry with matching `--call-id` returns original `DEC-*` |
| `checkV14TraceIntegrity` (verdicts) | 0 on-disk verdicts still requires `>= 3` completed panelists | unreadable child log fails closed | `v7–v13` exempt | rejects Lead/non-panelist verdict writes, multi-verdict panelists, and unattributed on-disk verdict files | checks every catalogued available child in session tree | passes only once each verdict file is written by one completed `panelist` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `ask-receipt.ts` / `tamper-audit.ts` | existing `assertContainedPath(..., { rejectSymlinks: true })` unchanged | `logError` on any audited Lead or child session fails closed with readable error |

## Alternatives

- Require every Lead skill to extract and pass `--call-id` manually (lost: models omit flags and `user_turn` replies have no tool `call_id` anyway).
- Trust `DECISIONS.md` order without `turn_seq` (lost: trace verification could not prove which turn authorized which decision or detect opening-turn reuse).
- Keep verdict audit limited to Lead and completed panelists (lost: `analyst` could ghostwrite all 3 verdicts and pass `checkTrace`).
- Promote to openspec/rejected/: no (existing `R-021`, `R-023`, `R-028` already cover these rules)

## Risks / Trade-offs

- Any existing `v14` test fixture that records two confirmed `owner=user` decisions using the same `call_id`, or relies on an opening user message as `user_turn` proof without a prior `assistant/message`/`ask_user_question` or `turn_seq`, will need updating to model honest human interaction.
- In `trace.ts`, auditing every non-panelist child reads their v4 JSONL once per `checkTrace` invocation; acceptable since child logs are small and local.

## Migration Plan

- Strictly scoped to `v14+` (`RUN_SCHEMA_VERSION` stays `14`). `v7–v13` and `specimens/cafe-payback` (`v12`) remain exempt.
