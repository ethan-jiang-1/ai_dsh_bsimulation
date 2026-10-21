---
name: pev-validate
description: Use when the Lead assigns a PEV lane and the validator must check the named hooks independently, without reading the executor's reasoning.
---

# PEV validation

1. Read `pev/<lane>/iter-<n>/PLAN.md`; enumerate its hooks and output contract.
2. Read the validated artifact, `basis/`, `scenarios/`, and only the sources
   the PLAN names. Do not read `EXECUTE.md`.
3. For each hook, record pass/fail and the exact evidence.
4. Write `pev/<lane>/iter-<n>/VALIDATE.md`:
   - `validation_verdict: pass | fail | human_review_required`;
   - per-hook results;
   - findings: `finding_id`, `severity` (CRITICAL/MAJOR/MINOR), `basis_refs`,
     `required_action`;
   - uncovered items.
5. PASS only when zero CRITICAL and all hooks pass. Never weaken a hook to get
   PASS. If an input is unreadable, fail and say why.
6. Do not modify the validated artifact, do not write PLAN/EXECUTE, do not ask
   the user.
