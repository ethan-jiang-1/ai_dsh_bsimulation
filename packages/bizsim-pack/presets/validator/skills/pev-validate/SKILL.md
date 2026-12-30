---
name: pev-validate
description: Use when the Lead assigns a PEV lane and the validator must check the named hooks independently, without reading the executor's reasoning.
---

# PEV validation

1. Read `pev/a/iter-<n>/PLAN.md` for the assessment lane, or `candidates/<id>/pev/c/iter-<n>/PLAN.md` for a candidate lane (iterations start at `iter-1`, never `iter-0`); enumerate its hooks and output contract.
   The PLAN carries `source_iteration` and either `source_basis_digest` (PEV-A)
   or `plan_digest` (and `comparison_round` when `>= 1`) (PEV-C); copy those
   values into VALIDATE unchanged.
2. Read the validated artifact, `basis/`, `scenarios/`, and only the sources
   the PLAN names. Do not read, `glob`, or `grep` any `EXECUTE.md` (not even to check existence).
3. Rely on deterministic program verification for arithmetic and units, and focus blind validation on three crisp rubrics per hook with exact evidence:
   - projected `scenarios/SCENARIOS.md` numbers and `## Formula Ledger` (when present) reconcile with `scenarios/model.json`;
   - `conditional_refs` propagate across causal chains and no `status: missing` Basis enters forward calculations;
   - `CRITICAL` risks and kill criteria from red-team/opposing panelists are preserved (never erased or weakened) in `assessment/DECISION.json`.
4. Write `pev/a/iter-<n>/VALIDATE.md` for the assessment lane, or `candidates/<id>/pev/c/iter-<n>/VALIDATE.md` for a candidate lane:
   - `validated_by: validator`;
   - `source_iteration` and `source_basis_digest` (PEV-A) or `plan_digest`,
     `comparison_round`, and `source_set` naming `PLAN.md` (PEV-C), copied from
     PLAN without backticks;
   - `validation_verdict: pass | fail | human_review_required`;
   - `## Hook results` table (`result` is strictly `pass` or `fail`, never notes);
   - exact `## Findings` table (one table per section, matching column count):
     `finding_id`, `severity` (CRITICAL/MAJOR/MINOR), `basis_refs`, `required_action`;
   - uncovered items.
5. PASS only when zero CRITICAL and all hooks pass. Never weaken a hook to get
   PASS. If an input is unreadable, fail and say why.
6. Do not modify the validated artifact, do not write PLAN/EXECUTE, do not ask
   the user.
7. Write natural-language evidence explanations and finding descriptions in the
   case delivery language recorded in `state.json` (`zh` or `en`), keeping
   required English headings, keys, `pass`/`fail`, and severity enums intact.
