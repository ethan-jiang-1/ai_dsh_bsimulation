# Proposal: scenario-oracle-freshness

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

`pnpm test` was red at a clean HEAD (`fbeed115`): the committed
`snapshots/session/lead-bsim-init/workspace.expected/` oracle still carried the
pre-change `reference/OPERATIONS.md` research paragraph that
`18d32a30` replaced in `packages/bizsim-pack/scaffold/templates/`. The scenario
compares the whole harvested tree byte for byte, so a template edit invalidates
an oracle it does not name.

Two facts made that land: the oracle is a byte copy of the scaffold shell that
no step re-derives, and the push lane for a pack change
(`verify --strict-warnings` + `test:spec` + `test:client:whole`) never runs the
evidence scenarios, so the drift had no red face until someone ran the whole
suite. `pnpm verify` is green on the same tree, so the repository's cheapest
local proofs cannot see this class.

## 可观察断言

- 入口: a maintainer runs `pnpm test` on a clone at HEAD, and a maintainer edits
  a `packages/bizsim-pack/scaffold/templates/**` file and pushes.
- 看到: the recorded `lead-bsim-init` scenario replays keylessly and its
  harvested workspace equals the committed oracle, and the push proof for a
  scaffold edit includes the evidence lane that replays the oracles.
- 反例: reverting the re-projected `reference/OPERATIONS.md` to the stale
  paragraph makes `tests/evidence/snapshot-scenarios.e2e.ts :: lead-bsim-init:
  replays keylessly and satisfies its manifest` fail on `the control starts
  green`; removing the scaffold route from `tools/dev/pre-push.ts` makes
  `tests/checks/dev/pre-push.test.ts :: a scaffold template move replays the
  recorded-session oracles` fail.

## What Changes

- Re-project the stale oracle file from its generator (`scaffold/templates/`),
  which is what `bsim init` copies into the case the scenario harvests.
- Add `pnpm test:evidence` (the `tests/evidence` lane) and route a
  `packages/bizsim-pack/scaffold/**` push to it, because the scaffold shell is
  the one pack input whose stale copy lives in a committed oracle.
- 明确不做：no new gate, no change to `verify`'s gate set, no oracle
  auto-rewrite (an oracle is reviewed evidence, not a generated artifact), and
  no vocabulary or template-content change.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`,
  `tools/dev/pre-push.ts`, `package.json` (`test:evidence`).
- Compatibility: the push lane gains one command for one path family; every
  other path family keeps its lane. `pnpm verify` is unchanged.
- Acceptance: `pnpm test` is green; a scaffold edit selects the evidence lane;
  a non-scaffold pack edit does not.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-767-snapshot-oracle-stale`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: a committed oracle must be re-derived from the generator that produces it, and the lane that proves it must run when the generator moves.
- not_split_because: the re-projection and the push route are the same obligation — the oracle is only trustworthy if the proof that reads it runs.
- landing_order: 1/1

## Change Focus

- primary owner: the recorded-session oracle and the path-scoped push router
- seam: distribution
- bounded question: which scaffold input has a committed copy that no local proof re-derives?
- adjacent contracts: `run/evidence` (recorded turns), `platform/distribution` (pack surface)
- evidence seam: the real keyless replay driver over a committed fixture (no model I/O)
- not in scope: keyed re-recording (`T-027`), new scenario worlds, oracle auto-generation
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `tools/dev/pre-push.ts` (the one owner of "which local proof runs on push")
- discovery entry: `pnpm test` red on a clean HEAD; the scenario test names the drifting file
- earliest capture layer: the keyless replay driver that harvests the workspace (`tests/evidence/snapshot-scenarios.e2e.ts`)
