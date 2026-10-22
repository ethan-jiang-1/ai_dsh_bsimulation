---
name: synthesize
description: Use when analysis, red team, panel, and PEV-A are complete and the Lead must write the assessment, D-IDs, and H1 review card.
---

# Synthesize

Write `assessment/ASSESSMENT.md`; its header carries the current
`source_iteration` and `source_basis_digest` (from `state.json` / `bsim digest`).

1. Core conclusion (one paragraph; what is supported and what is not).
2. Decision question and boundary.
3. Basis summary: most fragile 3 assumptions, decision-critical gaps.
4. Scenario table: base/upside/downside, outputs, sensitivity, triggers.
5. D-IDs: claim, basis refs, evidence refs, confidence, impact, review status.
6. Red-team failure modes and kill criteria.
7. Panel consensus, dissent, conditions, unanswered questions.
8. Human decisions needed.

Write `assessment/DECISIONS.md` with the D-* register. Only accepted/revised
D-IDs support settled conclusions; draft D-IDs stay visibly draft.

Then run `./bin/bsim check <run> --gate assessment`, advance to `reviewed`, and
record the H1 route at `reviewed`:
`./bin/bsim decide <run> --type review_route --option <finalize|candidates|stop>`.
If `finalize`, write FINAL and close; if `candidates`, advance to `candidates`;
if `stop`, stay at `reviewed`. Do not publish FINAL.
