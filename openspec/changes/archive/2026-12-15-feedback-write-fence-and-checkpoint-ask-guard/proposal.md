# Proposal: feedback-write-fence-and-checkpoint-ask-guard

## Why

The remaining boundary guards in `2026-12-15-case-pack-recovery-and-hitl-boundary-guards` close three live loopholes where agent prose or unguarded tool calls can bypass governed HITL checkpoints or draft artifacts: (1) agents can overwrite `human/FEEDBACK.md` directly (bypassing `bsim block` / `bsim feedback`) or write/present `deliverables/FINAL*.md` draft variants (e.g., `FINAL_draft.md`) before H2, (2) `ask_user_question` lacks a monotonic checkpoint state check on reserved checkpoint IDs (`h0_frame`, `basis_authorize`, `h1_*`, `h2_disposition`) and can offer `h2_disposition` `adopt` before adoption guards settle, and (3) `start/SKILL.md` and `reference/COMMUNICATION.md` misname the `stress_test` route step as `adopt-or-stop` / `采纳/停` instead of `finalize-or-stop` / `继续定案/停`.

## 可观察断言

- 入口: Lead session invoking `write`/`bash`/`present`/`ask_user_question` under `installHostToolGuards` (`role-guard.ts`) or loading `presets/lead/skills/start/SKILL.md` + `scaffold/templates/run/reference/COMMUNICATION.md`.
- 看到: Writing/mutating `human/FEEDBACK.md` is denied with `BIZSIM_FEEDBACK_WRITE_DENIED`, writing/presenting `deliverables/FINAL*.md` variants before H2 is denied, out-of-phase/blocked/unguarded reserved checkpoint asks are denied with `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`, and stress-test route wording reads `finalize-or-stop` / `继续定案/停`.
- 反例: Removing `human/FEEDBACK.md` from `PROTECTED_WRITE_FILES`, narrowing `FINAL_DELIVERABLE_RE`, skipping `checkpointAskDecision`, or restoring `adopt-or-stop` causes `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/checkpoint-ask-guard.spec.ts`, or `tests/contracts/kickoff-briefing.spec.ts` to fail red.

## What Changes

- Fence `human/FEEDBACK.md` across structured write tools and shell mutations in `egress.ts` (`BIZSIM_FEEDBACK_WRITE_DENIED`).
- Broaden `FINAL_DELIVERABLE_RE` in `role-guard.ts` to cover `deliverables/FINAL*.md` variants before H2.
- Export `checkpointAskDecision` in `egress.ts` and enforce it monotonically in `role-guard.ts` BEFORE the unbound early return so post-H0 reserved prefixes (`basis_authorize`, `h1_*`, `h2_disposition`) fail closed when unbound, blocked, pending-block, out of phase, or offering `adopt` with unsatisfied `adoptionGuardsOpen`.
- Fix `stress_test` route terminology from `adopt-or-stop` / `采纳/停` to `finalize-or-stop` / `继续定案/停` in `start/SKILL.md` and `COMMUNICATION.md` (plus `workspace.expected/`).
- 明确不做：Does not gate arbitrary non-reserved user clarification question IDs (`clarify_*`), does not block `h0_frame` before case creation (`run === null`), and does not alter host `vendor/dsh/`.

## Capabilities

### New Capabilities

- none: all changes refine existing protected HITL/agent boundary contracts

### Modified Capabilities

- `agent/orchestration`: enforce monotonic checkpoint ask-card guards and align `stress_test` route terminology in Lead start/communication carriers
- `run/protocol`: fence `human/FEEDBACK.md` and pre-H2 `deliverables/FINAL*.md` draft variants against direct agent writes/presents

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/COMMUNICATION.md`
- Compatibility: additive error codes in `BIZSIM_ERROR_CODES`; existing compliant checkpoints and non-reserved clarification asks remain allowed.
- Acceptance: `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/checkpoint-ask-guard.spec.ts`, `tests/contracts/kickoff-briefing.spec.ts`, full `pnpm test`, `pnpm verify --strict-warnings`, and independent Track A subagent audit.

## Decomposition

- source_issue: `2026-12-15-case-pack-recovery-and-hitl-boundary-guards`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 fixed pack recovery (`bin/bsim.mjs`) and CLI/contract idempotency; Change 2 finishes the HITL egress/ask-card fences and aligned route wording under one human-approved boundary batch.
- not_split_because: `human/FEEDBACK.md` write protection, `FINAL*.md` draft protection, `checkpointAskDecision`, and H1/H2 terminology alignment all enforce the same HITL/checkpoint integrity boundary across `egress.ts`/`role-guard.ts`/Lead carriers.
- landing_order: After `pack-compat-entry-and-decision-idempotency` (1/2).

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts` and `packages/bizsim-pack/src/hitl/role-guard.ts`
- seam: protocol
- bounded question: How should direct agent writes to `FEEDBACK.md`/`FINAL*.md`, out-of-state reserved checkpoint asks, and `stress_test` route terminology be enforced fail-closed without blocking pre-case H0 or general clarifications?
- adjacent contracts: `src/lib/decisions.ts` (`decisionRejection`, `decisionNoteValue`), `src/lib/brief-core.ts` (`adoptionGuardsRejection`), `src/lib/ledger.ts` (`pendingBlockRequest`, `appendDecision`)
- evidence seam: `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/checkpoint-ask-guard.spec.ts`, `tests/contracts/kickoff-briefing.spec.ts`
- not in scope: non-reserved clarification questions, client UI changes, `vendor/dsh/` modifications
- triggered policies: `openspec/policies/human-decision-boundaries.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- approver: human: user
- date: 2026-12-15
- decision: approved
- conditions: Explicit user authorization in session prompt ("按这个REPO要求的流程走 静默自主执行", "需要完整的所有的东西都得到落地") plus independent Track A subagent review before archival and issue closure.
- rejected_impact: R-021, R-023 (reinforces existing prose-trust and human-owned ledger/HITL boundaries without reopening any rejected route)

## Routing

- class: protected
- single home: packages/bizsim-pack/src/hitl/
- discovery entry: packages/bizsim-pack/src/hitl/role-guard.ts
- earliest capture layer: in-process vitest (`tests/hitl/*.spec.ts`, `tests/contracts/kickoff-briefing.spec.ts`)
