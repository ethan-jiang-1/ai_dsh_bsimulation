# Proposal: pev-gate-requires-pass

## Why

`bsim check --gate pev` accepts a newest `VALIDATE.md` that contains
`validation_verdict: fail`; it checks only that the field exists. A run can
therefore advance past an officially failed PEV validation without human
adjudication. This actually happened in `runs/sample-2`: iter-3 failed, and the
run advanced to `simulated`.

## What Changes

- The PEV gate fails unless the newest iteration's `VALIDATE.md` contains
  `validation_verdict: pass`.
- A missing or non-pass verdict does not advance the run; a disputed fail needs
  a human decision or a new independent validation outside the gate.
- 明确不做：no automatic override, no fourth-validator orchestration, no change
  to PEV lane file layout.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: add the PEV verdict requirement to the phase-advance contract.

## Impact

- Owner file: `packages/bizsim-pack/src/lib/check.mjs`.
- Test: `tests/lib/run.test.mjs` (a fail verdict must fail the gate).
- Compatibility: existing runs with a passing newest iteration are unaffected;
  `runs/sample-2` now correctly fails `check pev`.
- Acceptance: `pnpm verify`, `pnpm test`, `openspec validate
  pev-gate-requires-pass --strict`.

## Decomposition

- source_issue: `_backlog/bugs/2026-10-22-pev-gate-accepts-fail.md`
- change_count: 1
- why_this_many: one gate contract in one capability (`run-protocol`), one
  landing, one red test.
- not_split_because: the spec delta, gate fix, and test must agree in one
  reviewed change; no second capability.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: gate
- bounded question: may a run advance when the newest PEV verdict is fail?
- adjacent contracts: `bsim check`, `bsim advance`, PEV lane layout
- evidence seam: `tests/lib/run.test.mjs` fail verdict + real `runs/sample-2`
- not in scope: automatic repair, fourth validator, human override command
- triggered policies: evidence-and-claims; human-decision-boundaries

## Approval

- approver: user instruction (2026-10-22)
- date: 2026-10-22
- decision: approved
- conditions: fail-closed; no automatic override

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/check.mjs`,
  `openspec/specs/run-protocol/spec.md`, `tests/lib/run.test.mjs`
- single home: `checkPev` in the pack
- discovery entry: `bsim check --gate pev`
- earliest capture layer: PEV gate test
