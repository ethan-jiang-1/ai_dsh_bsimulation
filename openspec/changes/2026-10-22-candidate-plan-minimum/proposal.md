# Proposal: 2026-10-22-candidate-plan-minimum

## Why

The candidate template has headings, but no gate reads them. A thin prose plan
can reach `validated`; the PEV gate checks lane files and a verdict, not the
plan’s rows; `VALIDATE.md` does not name `PLAN.md` as a source. There is no
level, no concrete-value rule, and no candidate skill.

## What Changes

- Create a `candidate-plan` capability: `plan_level`
  (`sketch|draft|candidate`), a section/table matrix per level, and a
  concrete-value rule (`TBD`/`TODO`/empty/`-` fail; `unknown` needs an owner and
  route).
- Add a `plan` gate (`min_schema: 7`), include it in the `validated` advance set,
  and add it to the `--gate` list; a `quick_review`/`stress_test` reports
  not-applicable.
- PEV-C `VALIDATE.md` names `PLAN.md` in its source set; a verdict without the
  plan is invalid.
- Add a `candidate` Lead skill; extend the template to 12 sections and the
  level matrix.
- Bump the run contract to v7; legacy runs skip the plan gate.
- 明确不做：no candidate state file, no strategy-quality judgment, no full
  12-section requirement at `sketch`.

## Capabilities

### New Capabilities

- `candidate-plan`: the candidate plan content, level, and gate.

### Modified Capabilities

- `run-protocol`: the `validated` advance set and the PEV-C source set.

## Impact

- Owner files: `gates/plan.mjs` (new), `gates/pev.mjs`, `check.mjs`, `state.mjs`
  (v7), `candidates/CANDIDATE.template.md`, a new `candidate` skill,
  run manual/NODES, docs, tests.
- Compatibility: new runs are v7; v0–v6 runs skip the plan gate; the old PEV
  lane checks still run.
- Acceptance: a thin plan, a placeholder owner, and a missing plan at
  `validated` fail; a valid draft and a candidate-level plan pass.

## Decomposition

- source_issue: `2026-10-22-candidate-plan-minimum`
- change_count: 1
- why_this_many: the plan content, the level matrix, the gate, and the
  `validated`/PEV wiring are one plan-quality seam.
- not_split_because: a gate without content is blind; content without a gate is
  optional prose.
- landing_order: 1/1

## Change Focus

- primary owner: `candidate-plan` + a `run-protocol` delta
- seam: gate
- bounded question: can a thin prose plan reach `validated`?
- adjacent contracts: I4 (active candidate/plan_digest), I6 (computed KPIs),
  `expert-panel`/PEV.
- evidence seam: `tests/lib/candidate-plan.test.mjs`.
- not in scope: strategy quality, a candidate state machine, or I8 rerun.
- triggered policies: none: no policy file applies; this is the candidate-plan
  content contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/gates/plan.mjs`,
  `packages/bizsim-pack/src/lib/{check,pev}.mjs`,
  `packages/bizsim-pack/src/lib/state.mjs`, the candidate template, the
  `candidate` skill, `docs/`.
- single home: `openspec/specs/candidate-plan/spec.md` + `run-protocol`
- discovery entry: `_backlog/issues/2026-10-22-candidate-plan-minimum.md`
- earliest capture layer: a keyless test in `tests/lib/candidate-plan.test.mjs`
