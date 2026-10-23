---
name: simulate
description: Use when the Basis is ready and the Lead must assemble the Agent Team, run domain analysis, red team, panel, and PEV-A, then synthesize the assessment.
---

# Simulate

1. Decide the roster from `run_type` (roster in `reference/OPERATIONS.md`). Spawn
   the teammates first, then create Team tasks with `subject`, `description`
   (include acceptance), `write_scopes`, and `blocked_by`; assign the owner with
   `team_task_update` action `reassign` (there is no `owner` on create). Use
   `wait_agent` until each teammate is inactive, then read the file.
2. Spawn teammates for analyst/critic. Put the methodology file and output path
   in every spawn brief. They inherit the Lead composition; do not assume a
   domain preset.
3. Analyst produces `work/<lens>.md` (copy `work/<lens>.template.md`). Critic
   produces `work/red-team.md` (copy `work/red-team.template.md`).
3b. Before analysis, the Lead writes `scenarios/SCENARIOS.md`: Driver Tree,
   `## Derived Metrics` (`formula_ref` + `B-*` per row), and Scenario Matrix,
   plus `scenarios/model.json` with each parameter mapped to a `B-*`. Run
   `./bin/bsim calc <run>` to compute the outputs; do not hand-write a number.
   A base-only matrix needs a non-empty `no_alternative_reason`.
4. Run PEV-A:
   - Planner writes `pev/a/iter-1/PLAN.md` with hooks and the current
     `source_iteration` + `source_basis_digest`.
   - Executor writes `EXECUTE.md` only to plan.
   - Validator is an independent `subagent` with `agent_preset: validator`; it
     reads PLAN + basis/scenarios + assessment, not EXECUTE reasoning, and copies
     the headers into VALIDATE.
   - Lead writes `DISPOSITION.md`, then `./bin/bsim check <run> --gate pev`.
   - PEV-C follows the same rule with `source_iteration` + `plan_digest`; the
     gate checks only `state.active_candidate`.
5. Panel: write `panel/RUBRIC.md` and `brief.md` before spawning. The brief
   names at least one `B-*` and one scenario input (`base`/`upside`/`downside`).
   Spawn 3–5 one-shot panelists with different lenses. Each writes one verdict
   JSON, no cross-talk. Lead writes `PANEL.md`, preserving dissent; no averaging.
6. When analysis, red team, panel, and PEV-A are complete, load `synthesize` with
   the `skill` tool. It writes `assessment/ASSESSMENT.md` and
   `assessment/DECISIONS.md`, then records the H1 route.
7. The Basis skill already authorized and advanced the case to `simulated`; do
   not advance to `simulated` again. `synthesize` owns the assessment and H1; do
   not write them here.
