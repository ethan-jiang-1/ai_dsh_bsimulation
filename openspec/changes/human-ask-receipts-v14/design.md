# Design

## Context

- Touched DSH plugin plane(s): both deterministic software plane (protocol/ledger/CLI/state schema v14) and host runtime passive listeners (`tools/result`, `session/event`, `session/disposed`).
- Checked rejected: `R-001` (read-only `vendor/dsh/`), `R-006` (no custom events written to DSH session logs; passive observation only), `R-023` (human sovereignty on H0/Basis/H1/H2, `operator` distinct from `human`), `R-028` (strict `v14` gating preserving `v7–v13` compatibility).
- Upstream DSH shapes verified in `vendor/dsh/packages/interaction/tool-ask-user/src/timed.ts`, `vendor/dsh/packages/interaction/user-questions/src/index.ts`, and `vendor/dsh/packages/core/tools/src/contracts.ts`:
  - Sync answer in `tools/result` / logged `tool/result`: `{"answers":[{"id":"...","selected":["..."],"custom":"..."}]}`; timeout returns `{"pending":true,"callId":"...","message":"..."}`; skipped items carry empty `selected: []` and no non-empty `custom`.
  - Deferred answer in `session/event` / logged `user/message`: `data.source = { kind: 'user-question-reply', callId, outcome: 'answered' }`, `data.content[0].text = JSON.stringify({ kind: 'answer_to_pending_question', tool: 'ask_user_question', callId, questions, answers })`.

## Goals / Non-Goals

- Goals: durable `0600` `logs/asks.jsonl` receipt ledger protected from agent writes; dual-source verification against both `logs/asks.jsonl` and readable DSH session logs; H0 pre-case memory buffer flushed on bind; per-iteration `rerun` invalidation preserving whole-case `frame_run`/`research_approve`; explicit `--owner operator` preserved for offline CLI/automation.
- Non-Goals: mutating DSH session logs, altering `vendor/dsh/`, or enforcing PEV/panelist tamper checks (owned by Change 2/2).

## Decisions

1. **Dedicated `src/lib/ask-receipt.ts` and `src/host/ask-receipts.ts`**: keeps `module-surface.spec.ts`-pinned exports of `state.ts`, `ledger.ts`, `session-log.ts`, `init.ts`, `trace.ts`, `publish.ts`, and `hitl/answers.ts` unchanged while establishing one reusable reader/writer seam (aligned with `T-032`).
2. **Non-destructive `logs/asks.invalidated.json`**: unlike `present.invalidated.json` (which truncates `present.jsonl`), `rerun` writes `{ invalidated_at, session_id, max_seq, iteration }` WITHOUT truncating `logs/asks.jsonl` so whole-case `frame_run` and `research_approve` receipts remain verifiable across iterations.
3. **Strict `callId` non-degradation**: when `--call-id` is supplied, verification requires a matching valid non-invalidated `ask_receipt` (never falling back to `user_turn`). Only omitted `--call-id` may verify via a real post-invalidation `user/message` chat turn (excluding skipped/unanswered `user-question-reply` events).
4. **Egress protection**: `logs/asks.jsonl` and `logs/asks.invalidated.json` join `PROTECTED_WRITE_FILES` in `src/hitl/egress.ts`, blocking both structured write tools and shell mutations with `BIZSIM_ASK_RECEIPT_WRITE_DENIED`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `verifyHumanDecisionProof` | rejects missing proof on v14+ `--owner human` | rejects corrupt `asks.jsonl` row (skipped) & corrupt `asks.invalidated.json` (fail-closed `MAX_SAFE_INTEGER`) | `v7–v13` exempt; `--owner operator` records `proof=operator` | `v14+` requires `ask_receipt` or `user_turn` | checks `row.session_id === state.session_id`; respects per-iteration watermark only for per-iter checkpoints | succeeds once a valid human reply arrives |
| `PROTECTED_WRITE_FILES` (`logs/asks.*`) | not matched for non-ask paths | fails closed via existing egress guard | applies regardless of schema version | blocks write tools & shell mutations | blocks all agent roles | still denied until routed via host passive listener |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `ask-receipt.ts` (`readAskReceipts` / `readAskInvalidation` / `appendAskReceipt`) | `assertContainedPath(..., { rejectSymlinks: true })` fails closed | unreadable `asks.invalidated.json` returns `at: Number.MAX_SAFE_INTEGER` (fail-closed); unreadable `asks.jsonl` throws `GrammarError` / error |

## Alternatives

- Truncating `logs/asks.jsonl` on `rerun` (lost: destroys whole-case `frame_run`/`research_approve` receipts carried across iterations).
- Modifying `vendor/dsh/` to emit a custom answered event (lost: violates `R-001` and `R-006`).
- Silently degrading a failed `--call-id` to `user_turn` (lost: lets a timed-out `pending` card pass by pointing at an unrelated earlier message).
- Promote to openspec/rejected/: no (existing `R-001`, `R-006`, `R-023`, and `R-028` already govern these boundaries)

## Risks / Trade-offs

- Existing headless CLI tests calling `bsim decide --owner human` without session/ask receipts must migrate to `--owner operator` or seed authentic `logs/asks.jsonl` receipts.
- A verified human reply proves human participation, not business judgment quality (`CHARTER.md §6` Limit).

## Migration Plan

- `RUN_SCHEMA_VERSION` bumps `13 → 14`. Existing `v7–v13` cases and bundled `specimens/cafe-payback` (`v12`) remain exempt and read cleanly.
- `snapshots/session/lead-bsim-init/workspace.expected/{CURRENT.md,RUN_RECORD.md,state.json}` and `openspec/specs/run/gates/spec.md` current-schema marker update to `v14`.
