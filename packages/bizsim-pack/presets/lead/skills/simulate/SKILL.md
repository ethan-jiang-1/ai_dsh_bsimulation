---
name: simulate
description: Use when the Basis is ready and the Lead must assemble the fixed worker roster, run domain analysis, red team, panel, and PEV-A, then synthesize the assessment.
---

# Simulate

0. Run goal is active; H0/H1/H2 are hard gates (never advance or write `state.json` while an Ask is pending).
1. Pick roster by `run_type` (`reference/OPERATIONS.md`) and spawn fixed-preset `analyst` (per lens) and `critic` workers (each prompt must state methodology file, output path, and acceptance). `send_message` is Lead-only one-way steering; children lack `send_message` and `bash` shell, reporting via final output / `subagent-settled` (never poll with `bash sleep`). Lead inspects via `bizsim_state`, computes/verifies via `bizsim_calc`/`bizsim_check` (or `./bin/bsim calc` / `./bin/bsim check`), and routes `VALIDATE.md` fixes back to `validator`. No generic `subagent` or task board.
2. Analysts write `work/<lens>.md` (from `work/<lens>.template.md`); Critic writes `work/red-team.md` (`work/red-team.template.md`).
3. Before analysis, check `CURRENT.md` `- simulation:` (or `bizsim_state` / `./bin/bsim status <run>`): if `multi-period-cashflow`, load the `multi-period-cashflow` skill and author `scenarios/timeseries.json` (`bizsim-timeseries/1`) + `scenarios/SCENARIOS.md` (`Scenario Matrix`) with integer-aligned `B-*` units (`R-033`); otherwise (`what-if`), write `scenarios/SCENARIOS.md` (Driver Tree, `## Derived Metrics` with `formula_ref` + `B-*`, Scenario Matrix; base-only needs `no_alternative_reason`) and `scenarios/model.json` (each param mapped to `B-*`; if no `calc.*` fits, set `derived: []` + `derived_not_applicable_reason`). Preview formulas via `bizsim_calc` (`formula_ref` + `values`) and execute full calculation via `bizsim_calc({ write: true })` or `./bin/bsim calc <run>`; never hand-write computed outputs.
4. **PEV-A** (max 3 attempts: initial + 2 retries; 4th is invalid → write `human_review_required`, run `bsim block` for human `block_disposition`):
   - Planner writes `pev/a/iter-1/PLAN.md` with hooks + current `source_iteration` & `source_basis_digest`; Executor writes `EXECUTE.md` only to plan.
   - Spawn independent `validator` (name lane/iter in description). It reads PLAN + basis/scenarios/assessment (never EXECUTE reasoning) and writes `VALIDATE.md` (`validated_by: validator`).
   - Lead writes `DISPOSITION.md`, then runs `bizsim_check` (`gate: "pev"`) or `./bin/bsim check <run> --gate pev`. (PEV-C uses `source_iteration` + `plan_digest` on `state.active_candidate`.)
5. **Panel**: write `panel/RUBRIC.md` and `panel/brief.md` (copy `panel/brief.template.md`; include `- Run`, `- Question`, `- Basis` with `B-*`, `- Scenarios` with `base`/`upside`/`downside`) before spawning 3–5 `panelist` children (no cross-talk; each writes `panel/verdicts/<lens>.json` per `panel/verdict.template.json` with `strong_support | support | conditional | oppose | strong_oppose`). Lead writes `PANEL.md` with non-empty `## Consensus` (state `mixed`/`split`/`分歧` when split), `## Dissent`, `## Conditions`, `## Unanswered` (no averaging).
6. When analysis, red team, panel, and PEV-A finish, load `synthesize` (do not re-advance to `simulated`; `synthesize` owns assessment and H1).
