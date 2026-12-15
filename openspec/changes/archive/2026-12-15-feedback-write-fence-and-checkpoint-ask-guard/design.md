# Design

## Context

- Plane: deterministic software plane + model-visible agent plane (Lead skill & communication carrier + monotonic `ctx.tools.guard()` host executor).
- Checked rejected: `R-014..R-018` (`agent`), `R-019..R-031` (`run`); specifically `R-021` (do not trust prompt prose), `R-023` (human-owned HITL boundaries and pre-H2 `FINAL.md` gating).

## Goals / Non-Goals

- Goals:
  - Fence `human/FEEDBACK.md` identically to `human/ANSWERS.json` in `PROTECTED_WRITE_FILES` across structured write tools and shell mutations.
  - Extend `FINAL_DELIVERABLE_RE` in `role-guard.ts` to cover `FINAL*.md` draft variants (`FINAL_draft.md`, `FINAL-v1.md`, `FINAL.v1.md`, etc.) before H2.
  - Add pure/deterministic `checkpointAskDecision` in `egress.ts` and invoke it monotonically in `role-guard.ts` before the unbound-session early exit so post-H0 reserved IDs (`basis_authorize`, `h1_*`, `h2_disposition`) cannot bypass state/phase/block/adoption guards while `h0_frame` remains valid pre-case and general clarification IDs remain unaffected.
  - Replace `adopt-or-stop` / `只有"采纳/停"` with `finalize-or-stop` / `只有"继续定案/停"` in `start/SKILL.md` and `COMMUNICATION.md`.
- Non-Goals:
  - Gating non-reserved clarification `question.id` values or mutating `vendor/dsh/`.

## Decisions

1. **Reuse `decisionRejection`, `pendingBlockRequest`, and `adoptionGuardsRejection`**: `checkpointAskDecision` imports the existing single-owner validators (`adoptionGuardsRejection` in `brief-core.ts`, `retryExhausted` in `decisions.ts` `dispositionPhaseRejection`, `pendingBlockRequest` with `problems` capture) rather than re-encoding phase or conditional_go guard logic (`user_global` guardrail #2). For `h2_disposition`, if the question payload includes an `adopt` option (distinguishing `COMMUNICATION.md` `revise` labels like `修订后采纳` / `Adopt with revision` from `adopt`, and failing closed on omitted or malformed options), open critical guards or missing/corrupt current-schema `DECISION.json` deny with `BIZSIM_CHECKPOINT_ASK_GUARD_DENIED` naming open guard IDs; `revise`/`alternative`/`reject` asks remain allowed.
2. **Pre-unbound check order in `role-guard.ts`**: Evaluate `checkpointAskDecision(scope, toolName, toolArgs)` immediately after `askTimeoutDecision` and BEFORE `if (scope.run === null && scope.cases.length === 0 && !scope.unreadable) return undefined`, ensuring post-H0 reserved checkpoints (`basis_authorize`, `h1_*`, `h2_disposition`) on unbound sessions fail closed while pre-case `h0_frame` and general triage/clarification questions remain permitted.
3. **`FINAL_DELIVERABLE_RE`**: Broaden to `/^deliverables\/FINAL[^/]*\.md$/i`, preventing agents from writing or `present`ing draft variants under `deliverables/` before H2 unlocks `FINAL.md`.

## Alternatives

- Separate validator list of blocked phases in `egress.ts`: rejected because it duplicates `DECISION_PHASES` / `decisionRejection` in `decisions.ts` and risks silent drift.
- Promote to openspec/rejected/: no (existing R-021 and R-023 already govern prose trust and HITL write fences)

## Risks / Trade-offs

- Editing `start/SKILL.md` changes assembled Lead surface slightly; must check `surface` gate (`pnpm surface:record` only if assembled snapshot needs refresh) and re-run `presets.spec.ts` byte ceiling checks (`<= 6200B` / catalog `<= 2200B`).
- Adding new code paths in `egress.ts` and `role-guard.ts` must stay within `complexity-budget.json` (`<= 40`) and `coverage-baseline.json` `maxUncovered` ceilings.

## Migration Plan

none
