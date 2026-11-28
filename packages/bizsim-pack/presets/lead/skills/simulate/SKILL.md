---
name: simulate
description: Use when the Basis is ready and the Lead must assemble the fixed worker roster, run domain analysis, red team, panel, and PEV-A, then synthesize the assessment.
---

# Simulate

0. The run goal is active. H0/H1/H2 are hard gates: if an Ask is pending, do
   not advance the phase or write `state.json`; the goal round may do read-only
   preparation. The goal is not a phase or retry scheduler.
1. Decide the roster from `run_type` (roster in `reference/OPERATIONS.md`). Start
   one `analyst` child per lens and one `critic` child with the fixed role tools.
   Put the methodology file, output path, and acceptance in every prompt. The
   role tool binds its preset; the child does not inherit the Lead. Use
   one-way `send_message` (Lead-only; children lack `send_message` and reply
   via final output / `subagent-settled`) to steer, and wait for completion
   notifications instead of `bash sleep` polling. Child presets also lack a
   `bash` shell, so Lead runs `./bin/bsim calc` / `./bin/bsim check`; route
   any `VALIDATE.md` format or content fixes back to `validator` instead of
   editing `VALIDATE.md` directly. Do not start a generic `subagent` or team;
   there is no task board.
2. Spawn the analyst/critic children. Put the methodology file and output path
   in every prompt. They are fixed-preset workers; do not assume a domain preset
   beyond the tool.
3. Analyst produces `work/<lens>.md` (copy `work/<lens>.template.md`). Critic
   produces `work/red-team.md` (copy `work/red-team.template.md`).
3b. Before analysis, the Lead writes `scenarios/SCENARIOS.md`: Driver Tree,
   `## Derived Metrics` (`formula_ref` + `B-*` per row), and Scenario Matrix,
   plus `scenarios/model.json` with each parameter mapped to a `B-*`. Run
   `./bin/bsim calc <run>` to compute the outputs; do not hand-write a number.
   If no closed `calc.*` formula matches the model/currency, set `derived: []`
   plus `derived_not_applicable_reason` in `model.json` and explain why under
   `## Derived Metrics` instead of forcing an unrelated metric.
   A base-only matrix needs a non-empty `no_alternative_reason`.
4. Run PEV-A:
   - Planner (Lead or `analyst`) writes `pev/a/iter-1/PLAN.md` with hooks and the
     current `source_iteration` + `source_basis_digest`.
   - Executor writes `EXECUTE.md` only to plan.
   - Validator is an independent `validator` child; start it with the lane/iter
     in the description. It reads PLAN + basis/scenarios/assessment, not EXECUTE
     reasoning, and copies the headers into VALIDATE with `validated_by: validator`.
   - PEV-A gets 3 attempts (initial + 2 retries); a 4th iteration is invalid.
     On exhaustion, write `human_review_required` and run `bsim block`; the human
     records `block_disposition`.
   - Lead writes `DISPOSITION.md`, then `./bin/bsim check <run> --gate pev`.
   - PEV-C follows the same rule with `source_iteration` + `plan_digest`; the
     gate checks only `state.active_candidate`.
5. Panel: write `panel/RUBRIC.md` and `brief.md` (copy the run-local
   `panel/brief.template.md`; the pack ships it at
   `scaffold/templates/run/panel/brief.template.md`) before spawning; the brief carries
   `- Run`, `- Question`, `- Basis` with a `B-*`, and `- Scenarios` with a
   scenario id. The brief
   names at least one `B-*` and one scenario input (`base`/`upside`/`downside`).
   Start 3–5 `panelist` children with different lenses. Each writes one verdict
   JSON (using `panel/verdict.template.json` with valid `verdict`:
   `strong_support | support | conditional | oppose | strong_oppose`), no
   cross-talk. Lead writes `PANEL.md` with four labelled sections — `## Consensus`
   (explicitly stating `mixed`/`split` or `分歧` when verdicts differ),
   `## Dissent`, `## Conditions`, `## Unanswered` — one non-empty line each,
   preserving dissent; no averaging. The panel gate reads these labels.
6. When analysis, red team, panel, and PEV-A are complete, load `synthesize` with
   the `skill` tool. It writes `assessment/ASSESSMENT.md` and
   `assessment/DECISIONS.md`, then records the H1 route.
7. The Basis skill already authorized and advanced the case to `simulated`; do
   not advance to `simulated` again. `synthesize` owns the assessment and H1; do
   not write them here.
