# Proposal: brief-gate-unreadable

## Why

`bsim check --gate brief` on a `assessment/DECISION.json` whose JSON parses to a
non-object (e.g. `null`) prints two contradictory lines: the read failure
("must contain a JSON object") and "assessment/DECISION.json is missing"
([BUG-206](../../../_backlog/bugs/BUG-206-brief-gate-calls-unreadable-missing.md)).
The second line is false: the file exists. The cockpit already distinguishes
unreadable from absent; the gate's early branch does not.

## 可观察断言

- 入口: `bsim check <case> --gate brief` on a case whose brief is `null`.
- 看到: one read-failure line naming the required JSON object; no "is missing".
- 反例: restore the unconditional missing line; the named gate regression goes red.

## What Changes

- `checkBrief` adds the missing line only when `briefStatus` reported no read
  error; a read failure keeps its own line.
- The run-gates brief requirement gains the unreadable/missing distinction and a
  scenario.
- 明确不做：no change to the field-level invalid path, the legacy branch, or the
  readiness vocabulary.

## Capabilities

### New Capabilities

- none: run-gates owns the brief gate.

### Modified Capabilities

- `run-gates`: the brief gate names an unreadable brief as unreadable, never as
  missing.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/brief.mjs`,
  `tests/lib/gates/brief.e2e.mjs`, `docs/spec-trace.md`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md`.
- Compatibility: an absent brief still reports missing; a field-invalid brief is
  unchanged; legacy runs keep their branch.
- Acceptance: the named regression red then green; the gate output has one
  diagnosis for each of absent/unreadable/invalid.

## Decomposition

- source_issue: `BUG-206-brief-gate-calls-unreadable-missing`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one gate output with one owner.
- not_split_because: the fix is one branch in `checkBrief`.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/gates/brief.mjs` (`checkBrief`)
- seam: gate
- bounded question: when a brief exists but is unusable, what does the gate say?
- adjacent contracts: the readiness `unreadable:brief` vocabulary; the field-level
  invalid path.
- evidence seam: the real `bsim check --gate brief` command.
- not in scope: the probe (BUG-205), the readers, or a new gate.
- triggered policies: `CHARTER.md` (one diagnosis per state)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/gates/brief.mjs`
- discovery entry: `bsim check --gate brief`
- earliest capture layer: the gate
