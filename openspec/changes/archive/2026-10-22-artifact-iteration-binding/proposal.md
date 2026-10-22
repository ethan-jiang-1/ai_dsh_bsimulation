# Proposal: 2026-10-22-artifact-iteration-binding

## Why

`state.iteration` is initialized and never changes; ASSESSMENT, CANDIDATE, and
PEV artifacts carry no source iteration or digest. The PEV gate walks every
`candidates/*/pev/c` lane and ignores `state.active_candidate`, so a stale
failing lane can block a close and an unselected passing lane can satisfy it.
`candidate_selection`/`candidate_disposition` accept free-text options, and a
decision can name a candidate that does not exist.

## What Changes

- ASSESSMENT carries `source_iteration` + `source_basis_digest`; the active
  candidate `PLAN.md` carries the same.
- PEV-A `PLAN.md`/`VALIDATE.md` carry `source_iteration` +
  `source_basis_digest`; PEV-C carries `source_iteration` + `plan_digest`.
- The PEV gate selects only the active candidate lane; a non-active lane is
  reported as superseded and cannot block or satisfy; no active candidate at
  `candidates` fails.
- `candidate_selection` (`select|build_alternatives|revise`) and
  `candidate_disposition` (`adopt|revise|alternative|reject`) are finite and
  phase-bound; a named candidate must exist; a `decision_review` disposition
  applies to the active candidate, and a non-candidate run records `none`.
- Bump the run contract to v4; legacy runs skip the new header checks.
- 明确不做：no candidate state file, no rerun command (I8), no second context
  digest, no candidate content gate (I7).

## Capabilities

### New Capabilities

- none: `run-protocol` owns state, evidence binding, PEV selection, and decisions.

### Modified Capabilities

- `run-protocol`: iteration/digest binding, active-candidate PEV, finite candidate
  decisions.

## Impact

- Owner files: `src/lib/gates/assessment.mjs`, `gates/pev.mjs`, `digest.mjs`,
  `ledger.mjs`, `state.mjs` (v4), the assessment/candidate/PEV templates, the
  simulate/synthesize/pev-validate/deliver skills, run manual/NODES, docs, tests.
- Compatibility: new runs are v4; v0–v3 runs skip the header checks; the PEV
  active-candidate selection applies to v4+; no migration.
- Acceptance: stale iteration/digest, wrong lane, unknown option, missing
  candidate, and a non-active disposition fail; a valid active lane passes.

## Decomposition

- source_issue: `2026-10-22-artifact-iteration-binding`
- change_count: 1
- why_this_many: iteration binding, PEV selection, and the candidate decision
  vocabulary are one currency/identity contract.
- not_split_because: headers without PEV selection validate the wrong lane;
  active selection without headers cannot tell whether the verdict is current.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: gate
- bounded question: can a stale or unselected piece of evidence look current?
- adjacent contracts: I5 (D-ID/FINAL), I7 (candidate plan), I8 (rerun).
- evidence seam: `tests/lib/iteration-binding.test.mjs`.
- not in scope: rerun, candidate content, a candidate state machine.
- triggered policies: none: no policy file applies; this is the `run-protocol`
  evidence-binding contract.

## Approval

- approver: user (direct instruction)
- date: 2026-10-23
- decision: approved
- conditions: follow the issue scope and `_backlog/methods/issues-to-openspec.md`;
  no vendor edits; keep the single state writer.

## Routing

- level: L2
- owner files: `packages/bizsim-pack/src/lib/gates/`,
  `packages/bizsim-pack/src/lib/{ledger,digest,state}.mjs`, the run templates,
  the Lead/Validator skills, `docs/`.
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `_backlog/issues/2026-10-22-artifact-iteration-binding.md`
- earliest capture layer: a keyless test in `tests/lib/iteration-binding.test.mjs`
