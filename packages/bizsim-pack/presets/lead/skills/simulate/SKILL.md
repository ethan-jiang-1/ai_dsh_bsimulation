---
name: simulate
description: Use when the Basis is ready and the Lead must assemble the fixed worker roster, run domain analysis, red team, panel, and PEV-A, then synthesize the assessment.
---

# Simulate

0. Run goal is active; H0/H1/H2 are hard gates (never advance or write `state.json` while an Ask is pending).
1. Pick roster by `run_type` (`reference/OPERATIONS.md`) and spawn fixed-preset `analyst` (per lens) and `critic` workers (state methodology file, output path, acceptance). `send_message` is Lead-only; children lack `send_message`/`bash` and report via final output (never poll with `bash sleep`). Use `bizsim_state`, `bizsim_methods`, `bizsim_calc`/`bizsim_check` (or `./bin/bsim calc`/`check`). No generic `subagent` or task board.
2. Analysts write `work/<lens>.md` (from `.template.md`); Critic writes `work/red-team.md`.
3. Check `CURRENT.md` `- simulation:` (or `bizsim_state` / `./bin/bsim status <run>`), load `sim-engines`, and call `bizsim_methods({ action: "describe", method: "<id>" })` for the active engine's SOP and minimal JSON skeleton (never read pack source):
   - For `what-if`, write `scenarios/SCENARIOS.md` (Driver Tree, `## Derived Metrics` with `formula_ref` + `B-*`, Scenario Matrix; base-only needs `no_alternative_reason`) and `scenarios/model.json` (`derived: []` + `derived_not_applicable_reason` if no `calc.*` fits); on v13+, match `scenarios[]` 1-to-1 with Scenario Matrix rows (`base` has no `overrides`; alternatives use numeric `overrides: { "B-*": <num> }` or `uncomputed_reason`).
   - For `multi-period-cashflow` (`scenarios/timeseries.json`), `funnel-cohort` (`scenarios/funnel-cohort.json`), `inventory-working-capital` (`scenarios/inventory-wc.json`), or `pricing-channel-mix` (`scenarios/pricing-mix.json`), follow `bizsim_methods(describe)` to write the engine artifact + 1-to-1 `scenarios/SCENARIOS.md` (`Scenario Matrix`).
   - Execute full calc via `bizsim_calc({ write: true })` or `./bin/bsim calc <run> --project` (never hand-copy numbers) and verify via `bizsim_check` (`scenario`, `structure`).
4. **PEV-A** (max 3 attempts; 4th -> `human_review_required`, `bsim block` for `block_disposition`):
   - Draft `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md` before validation.
   - Write `pev/a/iter-1/PLAN.md` (`./bin/bsim scaffold pev <run> --lane a --write`); Executor writes `EXECUTE.md` only to plan.
   - Spawn independent `validator` (reads PLAN + basis/scenarios/assessment, never EXECUTE) to write `VALIDATE.md` (`validated_by: validator`); route `VALIDATE.md` fixes to `validator`.
   - Write `DISPOSITION.md`, then run `bizsim_check` (`gate: "pev"`) or `./bin/bsim check <run> --gate pev --json`. (PEV-C uses `source_iteration` + `plan_digest` on `state.active_candidate`.)
5. **Panel**: If `panel/verdicts/*.json` already exist and `panel/PANEL.md` is missing, read `panel/brief.md` + each `panel/verdicts/*.json` via `read` (no shell loops on `panel/verdicts/`), immediately run `./bin/bsim panel tally <run> --write` as recorded (never skip because verdict text is terse), and report `mixed`/`split` consensus, named dissent, and conditions. Otherwise write `panel/RUBRIC.md`, run `./bin/bsim panel brief <run> --write` (`- Run`, `- Question`, `- Basis` with `B-*`, `- Scenarios` with `base`/`upside`/`downside`), spawn 3–5 `panelist` children (no cross-talk; `panel/verdicts/<lens>.json` per template: `strong_support | support | conditional | oppose | strong_oppose`), then run `./bin/bsim panel tally <run> --write` (`## Consensus` stating `mixed`/`split`/`分歧` when split, `## Dissent`, `## Conditions`, `## Unanswered`; no averaging).
6. When complete, load `synthesize` (do not re-advance to `simulated`).
