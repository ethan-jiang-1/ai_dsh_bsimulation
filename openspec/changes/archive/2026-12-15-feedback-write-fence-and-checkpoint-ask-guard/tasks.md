# Tasks

## 1. Red tests first (TDD)

- [x] 1.1 Extend `tests/hitl/write-fence-matrix.spec.ts` with `human/FEEDBACK.md` direct write/shell denial and `deliverables/FINAL*.md` draft variant denial before H2
- [x] 1.2 Create `tests/hitl/checkpoint-ask-guard.spec.ts` testing `h0_frame` pre-case allowance and post-H0 reserved prefix refusals (unbound, blocked, pendingBlockRequest, wrong phase, COMMUNICATION.md `revise` vs `adopt` label semantics, `retryExhausted`, unverified/malformed/corrupt `adopt` guards, unreadable/directory `state.json`/`human/FEEDBACK.md`)
- [x] 1.3 Extend `tests/contracts/kickoff-briefing.spec.ts` to assert `finalize-or-stop` / `继续定案/停` and forbid `adopt-or-stop` / `采纳/停` in `start/SKILL.md` and `COMMUNICATION.md`, and extend `tests/lib/run/decision-idempotency.spec.ts` for unkeyed-note `call_id`/`foo_call_id` hijack, sentinel `'none'` refusal, & full retry-conflict hardening

## 2. Implementation & Docs

- [x] 2.1 Add `FEEDBACK_WRITE_DENIED` and `CHECKPOINT_ASK_GUARD_DENIED` to `BIZSIM_ERROR_CODES` in `packages/bizsim-pack/src/shared/contracts.ts`
- [x] 2.2 Consolidate shared `adoptionGuardsRejection` in `packages/bizsim-pack/src/lib/brief-core.ts`, `retryExhausted` + boundary-anchored `decisionNoteValue` in `packages/bizsim-pack/src/lib/decisions.ts`, and `call_id` hijack/conflict/sentinel `'none'` hardening in `packages/bizsim-pack/src/lib/ledger.ts`
- [x] 2.3 Add `human/FEEDBACK.md` protection and export `checkpointAskDecision` in `packages/bizsim-pack/src/hitl/egress.ts` reusing `decisionRejection`, `pendingBlockRequest` (with `problems` capture), and `adoptionGuardsRejection`
- [x] 2.4 Broaden `FINAL_DELIVERABLE_RE` to `^deliverables/FINAL[^/]*\.md$` and invoke `checkpointAskDecision` before the unbound-session early exit in `packages/bizsim-pack/src/hitl/role-guard.ts`
- [x] 2.5 Update stress-test route wording in `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/COMMUNICATION.md`, refresh `snapshots/surface/assembled.json`, and register `checkpoint-ask-guard` in `tests/lib/README.md`

## 3. Sighting & Audit

- [x] 3.1 Real entry: Lead session calling `write`/`present`/`ask_user_question` through `evaluateHostToolGuard` and loading `start/SKILL.md` + `COMMUNICATION.md`
- [x] 3.2 Falsifier: prior to production edits, `write-fence-matrix.spec.ts` returned `null` on `human/FEEDBACK.md` write, `checkpoint-ask-guard.spec.ts` reported `checkpointAskDecision` `undefined`, and `kickoff-briefing.spec.ts` failed missing `finalize-or-stop`; restored to green
- [x] 3.3 Independent Track A subagent audit + full `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm test` (313/313 files, 2951/2951 tests), `pnpm test:coverage`, `pnpm check:baseline-guard -- --base b62aa454`, `pnpm probe:eval -- --self-check`, `pnpm openspec:check`, and `pnpm verify --strict-warnings`

## Delivery Record

- 外部行为: Agents can no longer write or shell-mutate `human/FEEDBACK.md` (`BIZSIM_FEEDBACK_WRITE_DENIED`) or write/present `deliverables/FINAL*.md` draft variants before H2; reserved `ask_user_question` checkpoints (`h0_frame`, `basis_authorize`, `h1_*`, `h2_disposition`) enforce phase, blocked/pending-block/corrupt/directory `human/FEEDBACK.md` state, `retryExhausted`, and `h2_disposition` `adopt` critical-guard checks before unbound-session delegation (`BIZSIM_CHECKPOINT_ASK_GUARD_DENIED`) while preserving `COMMUNICATION.md` `revise` labels (`修订后采纳` / `Adopt with revision`), pre-case `h0_frame`, and general clarifications; `stress_test` route wording uses `finalize-or-stop` / `继续定案/停`; `call_id` idempotency rejects `'none'`, unkeyed-note hijacks, and owner/candidate/digest/drafting mismatches.
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/COMMUNICATION.md`, `snapshots/surface/assembled.json`, `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/checkpoint-ask-guard.spec.ts`, `tests/lib/run/decision-idempotency.spec.ts`, `tests/contracts/kickoff-briefing.spec.ts`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema, prompt, permission, persistence
- 选层理由: `tests/hitl/*.spec.ts`, `tests/lib/run/decision-idempotency.spec.ts`, and `tests/contracts/kickoff-briefing.spec.ts` exercise real `egress.ts` / `evaluateHostToolGuard` / `ledger.ts` fences and shipped skill/reference carriers directly in-process in milliseconds without slower DSH process boot overhead
- 台阶: 2 (行为 spec)
- 实际跑了什么: `npx tsx checks/release/profile-smoke.ts --record-surface`, `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm probe:eval -- --self-check` (23 slices PASS), `pnpm test` (313/313 files, 2951/2951 tests PASS), `pnpm test:coverage` (host 121 files PASS, client 46 files PASS), `pnpm check:baseline-guard -- --base b62aa454` (PASS), `pnpm openspec:check` (PASS), `pnpm verify --strict-warnings` (32/32 gates PASS)
- 证据坐标: `tests/hitl/write-fence-matrix.spec.ts` :: `human/FEEDBACK.md is write-fenced and pre-H2 FINAL draft variants are denied across write, shell, and present`; `tests/hitl/checkpoint-ask-guard.spec.ts` :: `checkpointAskDecision allows pre-case h0_frame and general clarifications, while blocking unbound post-H0 reserved prefixes`, `checkpointAskDecision enforces phase legality, blocked/pendingBlock state, label semantics, retryExhausted, and adoption guards`; `tests/lib/run/decision-idempotency.spec.ts` :: `unkeyed note call_id/foo_call_id cannot hijack real --call-id and owner/digest/authorizeCandidates mismatches fail closed`; `tests/contracts/kickoff-briefing.spec.ts` :: `stress_test route step wording uses finalize-or-stop / 继续定案/停 instead of adopt-or-stop / 采纳/停`
- 先红检查: confirmed RED before production implementation — 4 failures across `write-fence-matrix.spec.ts`, `checkpoint-ask-guard.spec.ts`, and `kickoff-briefing.spec.ts`
- 未执行的检查: `pnpm test:mutants` (deferred to release/handoff gate per `AGENTS.md`)

## Deviation Register

- scope: addressed all Track A independent subagent audit findings — consolidated single-owner `adoptionGuardsRejection` in `brief-core.ts`, lifted `retryExhausted` + boundary-anchored `decisionNoteValue` into `decisions.ts`, hardened `call_id` idempotency against `'none'`, unkeyed-note hijacks, and owner/candidate/digest/drafting conflicts in `ledger.ts`, fixed Chinese boundary matching + fail-closed `problems` capture on `pendingBlockRequest(run, problems)` in `egress.ts`, broadened `FINAL_DELIVERABLE_RE` to `^deliverables/FINAL[^/]*\.md$`, covered all guard/catch branches via `tests/hitl/checkpoint-ask-guard.spec.ts`, and re-recorded `snapshots/surface/assembled.json`.
