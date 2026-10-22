# Proposal: 2026-10-22-panel-gate-content

## Why

`bsim check --gate panel` accepts an untouched scaffold `panel/brief.md` (every
`- Run:` line empty) and verdict JSON whose keys exist but whose arrays are all
empty (`src/lib/gates/panel.mjs` checks presence only). The spec already says
the brief SHALL freeze the Basis and scenario inputs, but nothing enforces it. A
`stress_test` can reach `reviewed` with a panel that was never briefed — the
same existence-vs-content gap the PEV gate had before
`pev-gate-requires-pass`. Found by the fresh-agent sweep, dimension 6.

## What Changes

- The panel gate fails when any `- <label>:` line in `panel/brief.md` has an
  empty value (the untouched scaffold now fails, like the blank Basis and
  assessment scaffolds already do).
- The panel gate fails when a verdict's `top_strengths`, `top_risks`,
  `must_answer`, or `basis_refs` is an empty array, when `verdict` is empty, or
  when `confidence` is not a finite number. `kill_criteria` may stay empty: a
  lens may legitimately find none, and forcing filler would be dishonest.
- 明确不做：no semantic quality judgment (the gate still cannot tell a good
  strength from a bad one), no new files, no verdict schema changes.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `expert-panel`: the rubric/brief and structured-verdicts requirements gain
  enforcement of non-blank content.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`,
  `tests/lib/artifact-gates.test.mjs`, `openspec/specs/expert-panel/spec.md`,
  `docs/spec-trace.md`.
- Compatibility: existing compliant runs are unaffected (their briefs are
  filled and their verdicts carry content); a run resting on blank scaffolding
  now correctly fails the panel gate.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-10-22-panel-gate-blank-content`
- change_count: 1
- why_this_many: one gate contract in one capability (`expert-panel`), one
  landing, red tests in the existing artifact-gates suite
- not_split_because: brief and verdict checks are the same "the structure gate
  must reject blank content" contract; splitting would land two
  half-enforcements
- landing_order: 1/1

## Change Focus

- primary owner: the panel gate
- seam: gate
- bounded question: what minimum content the panel gate demands beyond presence
- adjacent contracts: `simulation-basis` blank-template precedent; the
  `evidence-and-claims` policy (a verdict with empty evidence refs is prose,
  not evidence)
- evidence seam: `tests/lib/artifact-gates.test.mjs`
- not in scope: verdict quality, dissent semantics, PANEL.md prose checks
- triggered policies: `openspec/policies/evidence-and-claims.md` (empty
  `basis_refs` is a claim without evidence)

## Approval

- approver: user instruction (2026-10-22 sweep follow-up: P3 "panel gate 最小内容校验")
- date: 2026-10-22
- decision: approved
- conditions: kill_criteria stays optional-empty; no quality judgment

## Routing

- level: L3
- owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- single home: `checkPanel`
- discovery entry: `bsim check <run> --gate panel`
- earliest capture layer: artifact-gates test
