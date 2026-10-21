---
name: simulate
description: Use when the Basis is ready and the Lead must assemble the Agent Team, run domain analysis, red team, panel, and PEV-A, then synthesize the assessment.
---

# Simulate

1. Decide the roster from `run_type` (see docs/design/20-roles.md). Create Team
   tasks with owner, `blocked_by`, `writeScopes`, acceptance.
2. Spawn teammates for analyst/critic. Put the methodology file and output path
   in every spawn brief. They inherit the Lead composition; do not assume a
   domain preset.
3. Analyst produces `work/<lens>.md`. Critic produces `work/red-team.md`.
4. Run PEV-A:
   - Planner writes `pev/a/iter-1/PLAN.md` with hooks.
   - Executor writes `EXECUTE.md` only to plan.
   - Validator is an independent `subagent` with `agent_preset: validator`; it
     reads PLAN + basis/scenarios + assessment, not EXECUTE reasoning.
   - Lead writes `DISPOSITION.md`, then `./bin/bsim check --gate pev`.
5. Panel: write `panel/RUBRIC.md` and `brief.md` before spawning. Spawn 3–5
   one-shot panelists with different lenses. Each writes one verdict JSON, no
   cross-talk. Lead writes `PANEL.md`, preserving dissent; no averaging.
6. Synthesis: write `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md`
   (D-*). Every material claim cites B-* / D-* / evidence.
7. `./bin/bsim advance <run> --to simulated`; then prepare H1.
