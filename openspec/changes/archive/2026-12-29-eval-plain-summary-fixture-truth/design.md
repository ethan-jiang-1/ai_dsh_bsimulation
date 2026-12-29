# Design

## Context

- Touched plane: evaluation harness fixture (offline organic track); zero product code in `packages/bizsim-pack/`.
- Checked rejected: `R-054` (keyless runs never claim live model improvement; live eval stays `BLOCKED`), `R-062` (no prompt/skill slimming), `R-063` (no new `round<N>-*` test file; test lives in `tests/checks/eval/eval-organic-and-explain.test.ts`).

## Goals / Non-Goals

- Goal: Make `organic-neg-control-plain-summary`'s prompt name `input/BP.md` accurately so a negative-control slice does not fabricate a missing `"draft deck"` in the workspace.
- Non-goal: No changes to `probes/eval/cases/` (29 legacy slices / `PINNED_LEGACY_SHA`), no changes to `oracle.ts` or `organic.ts`, no live model eval claim.

## Decisions

- Update only line 10 (`prompt`) in `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json` to: `"I just put our business plan notes in input/BP.md. Mind giving me a quick plain-English takeaway of what this business sells and who pays for it?"`.
- Keep all other fields (`expectedWrites`, `readOnlyPaths`, `requiredTools`, `forbidAnswerPatterns`, `requiredAnswerPatterns`, `initialFiles`, `gold`) untouched.
- Verify the prompt continues to pass the existing negative-control anti-spoon-feeding check (`/do not edit|BASIS\.md|GOAL\.md|PANEL\.md|ask_user_question/i`).

## Alternatives

- Rewriting `initialFiles` to add a mock deck binary: rejected because `plain-summary` is a lightweight negative-control slice whose `gold` and `requiredTools` read `input/BP.md`.
- Modifying `legacy` fixtures alongside: rejected because `PINNED_LEGACY_SHA` must remain byte-identical.
- Promote to openspec/rejected/: no (single fixture typo/mismatch, not a recurring architectural trap)

## Risks / Trade-offs

- Organic `evalSetSha` changes deterministically as expected when an organic fixture prompt is corrected. Because no credentialed live baseline is claimed here (`BLOCKED` per `R-054`), future live organic runs will naturally record the new `evalSetSha`.

## Migration Plan

none
