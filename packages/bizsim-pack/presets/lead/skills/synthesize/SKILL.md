---
name: synthesize
description: Use when analysis, red team, panel, and PEV-A are complete and the Lead must write the assessment, D-IDs, and H1 review card.
---

# Synthesize

If the case is already at `reviewed`, skip the assessment rewrite and go to the
H1 route step; do not advance to `reviewed` again.

Write `assessment/ASSESSMENT.md`; its header carries the current
`source_iteration` and `source_basis_digest` (from `bizsim_state`, `state.json`, or `bsim digest`).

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

Write `assessment/DECISIONS.md` with the D-* register. Only accepted/revised
D-IDs support settled conclusions; draft D-IDs stay visibly draft. A `## Core
conclusion` citation must be a settled D-ID.

For a v9+ case (`run_schema_version >= 9`), before the reviewed advance:

1. Write `assessment/DECISION.json` with `call`, `criteria`, `crux`, `change`,
   `against`, `gaps`, `instrument`, `ask`, and `provenance`. Start from
   `assessment/DECISION.template.json`: replace every `<...>` (an enum
   placeholder lists the allowed values); an unfilled copy fails the gate.
   Name the row fields: `against.dissent[]` uses `lens` + `claim` + `what_would_resolve`
   (or `resolved_by`); `against.red_team[]` uses `failure_mode` +
   `kill_criterion`; `change[]` uses `current` + `source` (or `reason`);
   `gaps[].route` omits repeating `route_kind:`. Decisions belong in
   `provenance.decisions_recorded` (not `instrument`), and `--write` syncs
   confirmed `DEC-*` ids from `DECISIONS.md`. Re-run `--write` after H1/H2. An
   older shape (`dissent`, `criterion`, no `current`) renders with `(not
   stated)`; `--write` refuses a template `undefined`. Every number
   carries a unit and a period; every computed number a formula and inputs; an
   evidence route is not the candidate decision. The `brief` gate names a
   missing or placeholder field.
2. Copy `assessment/ASSESSMENT.template.md` (or include the `## Decision brief`
   region markers below), then run `./bin/bsim brief <run> --write`:

   ```markdown
   <!-- bizsim:brief:start -->
   ## Decision brief
   <!-- bizsim:brief:end -->
   ```
3. Verify via `bizsim_check` or `./bin/bsim check <run> --gate assessment` and `--gate brief`, then
   `./bin/bsim advance <run> --to reviewed`; the v9+ structure gate requires the
   brief too.

A v8 or earlier case skips steps 1–3 and keeps its twelve-section FINAL.

At `reviewed`, record the H1 route:
`./bin/bsim decide <run> --type review_route --option <finalize|candidates|stop>`.
`candidates` is legal only for `decision_review`; on `quick_review`/`stress_test`
offer `finalize|stop`.
If `finalize`, load `deliver`; if `candidates`, load `candidate`; if `stop`, stay
at `reviewed`. Each checkpoint is one card: for a run without candidates, the H1 answer records
`review_route`, and `deliver` asks a separate H2 `candidate_disposition` card. Do not record H2, write FINAL, or publish from this
skill.
