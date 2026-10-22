# Design

## Context

`candidates/CANDIDATE.template.md` has eight headings; no gate reads them. The
`validated` advance set is `structure + pev`. `gates/pev.mjs` checks lane files
and the newest verdict; `VALIDATE.md` does not name `PLAN.md`. A thin prose plan
can be validated. The live runs are legacy; a v7 run should be gated.

## Goals / Non-Goals

Goals: a level (`sketch|draft|candidate`); a section/table matrix per level; a
concrete-value rule; a `plan` gate; a `validated` set including `plan`; a PEV-C
source set naming `PLAN.md`; a candidate skill.

Non-goals: a candidate state file, strategy-quality judgment, a full 12-section
form at `sketch`, or a new authority layer.

## Decisions

1. **Level:** `plan_level: sketch|draft|candidate` in the `PLAN.md` header; no
   state field. The candidate skill sets it; the gate reads it.
2. **Matrix:** all levels need Plan At A Glance, Decision Basis, Scenario Fit;
   `draft` adds Workstreams, KPI And Guardrails, Risks/Triggers/Contingencies;
   `candidate` adds Validation And Open Decisions, Execution Readiness,
   Objective And Boundary, Main Bets, Cadence And Decision Rights, Dependencies
   And Preconditions.
3. **Rows:** each section is a table with fixed columns; every required cell is
   non-empty and not `TBD|TODO|as needed|pending|-|n/a`; `unknown` is allowed
   only when the same cell carries `owner:` and `route:`. A table with no row
   fails. Prose sections (Objective And Boundary) are non-empty and not a
   placeholder.
4. **Gate:** `plan` reads `candidates/<state.active_candidate>/PLAN.md`; no
   active candidate fails; a non-`decision_review` run reports not-applicable.
   `min_schema: 7`.
5. **Advance:** add `plan` to the `validated` set; a `decision_review` at
   `candidates` cannot reach `validated` without it. `quick_review`/`stress_test`
   never reach candidates (I3), and `--gate plan` is not-applicable.
6. **PEV:** `pev/c` `VALIDATE.md` names `PLAN.md` in a source line; a verdict
   without it fails. The `pev/a` lane does not need a candidate plan.
7. **Skill:** a new `candidate` skill is the procedure for the H1 route; it
   names the level matrix and `bsim check --gate plan`.
8. **Version:** v7; legacy runs skip the plan gate.

## Alternatives

- **Extend `run-protocol` only:** the plan content is not a phase/state contract;
  a new owner keeps the spec trace clear. Rejected.
- **Require all 12 sections at `sketch`:** turns a sketch into a form and
  discourages the first route. Rejected.
- **Judge strategy quality in the gate:** structural checks cannot judge
  strategy; PEV/human review owns quality. Rejected.
- **A candidate state file:** `active_candidate` + the directory is enough.
  Rejected.

## Risks / Trade-offs

- The lifecycle fixture candidate must become a full `draft`; a shallow fixture
  would now fail the gate.
- `unknown — owner/route` is a narrow escape hatch; a required KPI still cannot
  be invented.
- A v6 run at `validated` skips the plan gate; a new run is the migration.
- The PEV source line is a new template requirement; the validator skill must
  repeat it.

## Migration Plan

New runs are v7. v0–v6 runs keep the old `validated` set and skip `plan`. No
migration; a run that needs the plan gate starts a new run.
