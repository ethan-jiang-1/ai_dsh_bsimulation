# Proposal: human-ask-receipts-v14

## Why

`CHARTER.md §6` currently concedes that H0/H1/H2 recording is procedural (`bsim decide --owner human` accepts optional unverified `--call-id`). On live runs, a timed-out `pending` `ask_user_question` or an unanswered prompt could still be forced past H0, `basis_authorize`, H1, or H2. Bumping to `RUN_SCHEMA_VERSION = 14` introduces dual-source human ask receipts (`logs/asks.jsonl` + DSH session log verification) while preserving `v7–v13` compatibility and keeping explicit `--owner operator` distinct from `human`.

## 可观察断言

- 入口: Host `tools/result` / `session/event` listeners, `bsim decide --owner human|operator`, `bsim rerun`, and `CHARTER.md §6`
- 看到: v14+ `bsim decide --owner human` succeeds only with verified `ask_receipt` or `user_turn` proof (recording `proof=ask_receipt|user_turn`), `--owner operator` records `proof=operator`, H0 pre-case answers flush on bind, and `rerun` retires only per-iteration checkpoints without losing `frame_run`/`research_approve`
- 反例: `ask_user_question` returning `pending: true` or all-empty skipped answers is rejected; missing proof on v14+ `--owner human` fails non-zero; direct agent write/shell mutation to `logs/asks.jsonl` or `logs/asks.invalidated.json` is denied; `v7–v13` runs stay exempt

## What Changes

- Bump `RUN_SCHEMA_VERSION` from `13` to `14` and update `CHARTER.md §6` Detector/Limit plus `snapshots/session/lead-bsim-init/workspace.expected/` and `openspec/specs/run/gates/spec.md` current-schema marker.
- Add `packages/bizsim-pack/src/lib/ask-receipt.ts` (`logs/asks.jsonl`, `logs/asks.invalidated.json`, dual-source verification, per-iteration invalidation, and `verifyRecordedHumanDecisions` for trace reconciliation).
- Add `packages/bizsim-pack/src/host/ask-receipts.ts` (passive observer on `tools/result` for `ask_user_question` and `session/event` for `user/message` `user-question-reply`, plus in-memory H0 pre-case buffer flushed on `session-link` / `bizsim_enter_case`), wired in `src/index.ts`, `src/host/session-link.ts`, and `src/host/typed-tools.ts`.
- Protect `logs/asks.jsonl` and `logs/asks.invalidated.json` in `src/hitl/egress.ts` (`PROTECTED_WRITE_FILES`) with `BIZSIM_ASK_RECEIPT_WRITE_DENIED` in `src/shared/contracts.ts`.
- Enforce v14+ human proof verification in `src/lib/ledger.ts#appendDecision` (keeping `--owner operator` explicit and `v7–v13` exempt) and atomic per-iteration ask invalidation in `scripts/bsim/commands/rerun.ts`.
- 明确不做：不改 `vendor/dsh/`，不向 DSH 日志写自定义事件，不改动 `preset.patch.yml` 或 `SKILL.md` frontmatter，不在本变更内做 PEV 锚点或 `panelist` 篡改审计（归属 `independent-review-tamper-audit`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: passive dual-path human ask receipt capture (`tools/result` + `user-question-reply`), H0 pre-case buffering, and egress write protection on `logs/asks.jsonl` and `logs/asks.invalidated.json`.
- `run/protocol`: v14+ `bsim decide --owner human` requires verified `ask_receipt` or `user_turn` proof (with explicit `--owner operator` preserved) and `bsim rerun` invalidates only per-iteration checkpoints.

## Impact

- Owner files: `CHARTER.md`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/ask-receipt.ts`, `packages/bizsim-pack/src/host/ask-receipts.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- Compatibility: `v7–v13` cases and bundled `specimens/cafe-payback` (`v12`) stay exempt (`R-028`).
- Acceptance: L0/L1 deterministic unit and CLI e2e suites + `pnpm verify --strict-warnings` + independent auditor review + Checkpoint 2 `review: user`.

## Decomposition

- source_issue: `2026-12-26-03-human-receipts-and-review-audit-v14`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: separates human-decision receipt capture/protocol (`platform/host-runtime` + `run/protocol`, v14 bump) from shared tamper audit and PEV/trace/publish verification (`run/gates` + `run/evidence`) within `R-049` two-capability limit.
- not_split_because: both halves belong to the v14 human-sovereignty receipt contract consumed by `independent-review-tamper-audit`.
- landing_order: human-ask-receipts-v14 → independent-review-tamper-audit

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/ask-receipt.ts` + `packages/bizsim-pack/src/host/ask-receipts.ts`
- seam: protocol
- bounded question: how to prove a v14+ `bsim decide --owner human` row came from a non-pending, non-skipped human answer or chat turn without modifying `vendor/dsh/` or breaking H0 pre-case binds and `rerun` carry-over.
- adjacent contracts: `platform/host-runtime`, `run/protocol`, `run/gates` (current schema marker), `CHARTER.md §6`
- evidence seam: `tests/lib/host/ask-receipts.spec.ts` + `tests/lib/run/human-ask-receipts-v14.e2e.ts` + `bsim decide` / `bsim rerun`
- not in scope: `tamper-audit.ts`, PEV anchor validation, `panelist` independence, `publishRun` provenance guard
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-26
- decision: approved
- conditions: partial-archive without `--close`; consolidated `review: user` closeout at Checkpoint 2 alongside Issue `02`.
- rejected_impact: R-001, R-006, R-023, R-028

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/ask-receipt.ts` + `packages/bizsim-pack/src/host/ask-receipts.ts`
- discovery entry: `bsim decide --owner human` / `bsim rerun`
- earliest capture layer: in-process host listener tests (`ask-receipts.spec.ts`) and CLI e2e (`human-ask-receipts-v14.e2e.ts`)
