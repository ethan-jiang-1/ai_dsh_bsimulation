---
name: synthesize
description: Use when analysis, red team, panel, and PEV-A are complete and the Lead must write the assessment, D-IDs, and H1 review card.
---

# Synthesize

If the case is already at `reviewed`, skip the assessment rewrite and go to the
H1 route step; do not advance to `reviewed` again.

Finalize the drafted `assessment/ASSESSMENT.md` (and `assessment/DECISIONS.md`)
prepared before PEV-A validation; its header carries the current
`source_iteration` and `source_basis_digest` (prefill via `./bin/bsim scaffold assessment <run> --write`).

1. Core conclusion (one paragraph; what is supported and what is not).
2. Decision question and boundary.
3. Basis summary: most fragile 3 assumptions, decision-critical gaps.
4. Scenario table: base/upside/downside, outputs, sensitivity, triggers.
5. D-IDs (`assessment/DECISIONS.md`): `d-id`, `claim / judgment`, `basis_refs`,
   `evidence_refs`, `confidence`, `impact`, `status`
   (`draft|accepted|revised|rejected`), `reviewer` (`DEC-*`/`human:<name>` for a
   settled row), `plan_effect`. Accepted/revised need at least one
   `evidence_ready` `SRC-*`; a draft/rejected row never supports a conclusion.
6. Red-team failure modes and kill criteria.
7. Panel consensus, dissent, conditions, unanswered questions.
8. Human decisions needed.

Finalize the drafted `assessment/DECISIONS.md` D-* register. Only accepted/revised
D-IDs support settled conclusions; draft D-IDs stay visibly draft. A `## Core
conclusion` citation must be a settled D-ID.

For a v9+ case (`run_schema_version >= 9`), before the reviewed advance:

1. Write `assessment/DECISION.json` from `assessment/DECISION.template.json` (replace every `<...>`): `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, `provenance`. Row keys: `against.dissent[]` (`lens`, `claim`, `what_would_resolve`), `against.red_team[]` (`failure_mode`, `kill_criterion`), `change[]` (`current`, `source` or `reason`; v13+ links: `metric_id`/`scenario_id`/`strategy_id`/`formula_ref`), `gaps[]` (omit duplicate `route_kind:` in `route`; v13+ `basis_ref`). Decisions go in `provenance.decisions_recorded`. Run `./bin/bsim brief <run> --sync-facts` to sync objective Basis/scenario/panel/PEV facts without overwriting judgments, keeping units, periods, and formulas honest.
2. Ensure the drafted `assessment/ASSESSMENT.md` carries the `## Decision brief` markers from `assessment/ASSESSMENT.template.md` below (preserve the draft; do not copy a blank template over it), then run `./bin/bsim brief <run> --write` (re-run after H1/H2):

   ```markdown
   <!-- bizsim:brief:start -->
   ## Decision brief
   <!-- bizsim:brief:end -->
   ```
3. Verify via `bizsim_check` or `./bin/bsim check <run> --gate assessment` and `--gate brief` (v13+ checks all 4 ledgers), then `./bin/bsim advance <run> --to reviewed`.

A v8 or earlier case skips steps 1–3 and keeps its twelve-section FINAL.

At `reviewed`, record the H1 route:
`./bin/bsim decide <run> --type review_route --option <finalize|candidates|stop>`.
`candidates` is legal only for `decision_review`; on `quick_review`/`stress_test`
offer `finalize|stop`.
If `finalize`, load `deliver`; if `candidates`, load `candidate`; if `stop`, stay
at `reviewed`. Each checkpoint is one card: for a run without candidates, the H1 answer records
`review_route`, and `deliver` asks a separate H2 `candidate_disposition` card. Do not record H2, write FINAL, or publish from this
skill.
