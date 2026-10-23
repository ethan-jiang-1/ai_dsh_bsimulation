---
name: candidate
description: Use when the H1 route is candidates and the Lead must build or revise a candidate plan at the right level, then run the plan gate and PEV-C.
---

# Candidate

1. Read the H1 `review_route`, the Basis, scenarios, and assessment. The active
   candidate is `state.active_candidate`; a `candidate_selection` needs a
   `candidates/<id>/` directory.
2. Copy `candidates/CANDIDATE.template.md` to `candidates/C<id>/PLAN.md` and set
   `plan_level`:
   - `sketch`: Plan At A Glance, Decision Basis, Scenario Fit.
   - `draft`: + Workstreams, KPI And Guardrails, Risks, Triggers, And Contingencies.
   - `candidate`: + Validation And Open Decisions, Execution Readiness,
     Objective And Boundary, Main Bets, Cadence And Decision Rights,
     Dependencies And Preconditions.
3. Fill every required table cell with a concrete value; no `TBD`, `TODO`,
   `as needed`, `pending`, `-`, or `n/a`. Use `unknown — owner: ...; route: ...`
   only when a real validation owner and route exist.
4. Run `./bin/bsim check <run> --gate plan`; fix the named section/row.
5. Select/revise the candidate, write the PEV-C lane, and have the validator name
   `PLAN.md` in `VALIDATE.md`. Then `./bin/bsim check <run> --gate pev` and advance
   to `validated`.
6. Do not judge whether the strategy is good; PEV-C and the human H2 do that.
