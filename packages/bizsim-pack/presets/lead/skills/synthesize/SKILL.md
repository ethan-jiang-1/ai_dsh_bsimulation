---
name: synthesize
description: Use when analysis, red team, panel, and PEV-A are complete and the Lead must write the assessment, D-IDs, and H1 review card.
---

# Synthesize

If the case is already at `reviewed`, skip the assessment rewrite and go to the
H1 route step; do not advance to `reviewed` again.

Write `assessment/ASSESSMENT.md`; its header carries the current
`source_iteration` and `source_basis_digest` (from `state.json` / `bsim digest`).

1. Core conclusion (one paragraph; what is supported and what is not).
2. Decision question and boundary.
3. Basis summary: most fragile 3 assumptions, decision-critical gaps.
4. Scenario table: base/upside/downside, outputs, sensitivity, triggers.
5. D-IDs: id, claim, basis refs, evidence refs, confidence, impact, status
   (`draft|accepted|revised|rejected`), reviewer (`DEC-*`/`human:<name>` for a
   settled row), plan effect. Accepted/revised need at least one
   `evidence_ready` `SRC-*`; a draft/rejected row never supports a conclusion.
6. Red-team failure modes and kill criteria.
7. Panel consensus, dissent, conditions, unanswered questions.
8. Human decisions needed.

Write `assessment/DECISIONS.md` with the D-* register. Only accepted/revised
D-IDs support settled conclusions; draft D-IDs stay visibly draft. A `## Core
conclusion` citation must be a settled D-ID.

If the case is at `simulated`, run `./bin/bsim check <run> --gate assessment` and
advance to `reviewed`. At `reviewed`, record the H1 route:
`./bin/bsim decide <run> --type review_route --option <finalize|candidates|stop>`.
If `finalize`, load `deliver`; if `candidates`, load `candidate`; if `stop`, stay
at `reviewed`. Do not record H2, write FINAL, or publish from this skill.
