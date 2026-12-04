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
   - `candidate`: + Validation And Open Decisions, Execution Readiness Summary,
     Objective And Boundary, Main Bets, Cadence And Decision Rights,
     Dependencies And Preconditions.
3. Fill every required table cell with a concrete value; no `TBD`, `TODO`,
   `as needed`, `pending`, `-`, or `n/a`. Use `unknown — owner: ...; route: ...`
   only when a real validation owner and route exist.
4. The H1 answer records the complete comparison set in one command before running
   the aggregate `plan` gate; never split it across answers or change its
   membership afterwards:
   `./bin/bsim decide <run> --type candidate_selection --option select --candidates <id,id,id>`
   (1-3 distinct existing candidate ids; baseline/no-action is recorded outside
   this set and never counts toward the cap).
5. Run `./bin/bsim check <run> --gate plan`; fix the named section/row.
6. Write the PEV-C lane for a set member and have the validator name `PLAN.md`
   in `VALIDATE.md` with the current `plan_digest`, `comparison_round`, and
   `validated_by: validator`. Then
   `./bin/bsim check <run> --gate pev`; it passes only when every confirmed
   member has a current-round pass.
7. On a member's failed PEV-C: the owner revises that PLAN (new digest), then
   the root Lead re-asks H1 and the user reconfirms the unchanged comparison
   set (`--candidates` with exactly the same ids); `comparison_round` advances
   and the whole set is re-compared and revalidated. A candidate gets the
   initial attempt plus at most two retries; a fourth iteration is invalid and
   the gate rejects it. After the third failed attempt, record
   `human_review_required` and `bsim block`; the human records
   `block_disposition`. The route stays terminal-blocked with no H2 or FINAL.
8. Do not judge whether the strategy is good; PEV-C and the human H2 do that.

## Route

- After the H1 `review_route` is `candidates`, record the H1 set at `reviewed`
  first with
  `bsim decide <run> --type candidate_selection --option select --candidates <ids>`,
  run `bsim check <run> --gate plan`, and then `bsim advance <run> --to candidates`
  enters the comparison. Each member needs a passing `bsim check --gate pev`
  lane in the current comparison round; if a member fails PEV-C and revises
  `PLAN.md`, reconfirm the unchanged set at `candidates` with
  `bsim decide <run> --type candidate_selection --option select --candidates <ids>`
  to advance `comparison_round`.
- When every member passes, `bsim advance <run> --to validated`; H2 then records
  the disposition in `deliver`.
