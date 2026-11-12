# Proposal: closeout-evidence-gate

## Why

A change can archive while its own Delivery Record says an acceptance item never
ran. `2026-11-12-run-settings-surface` archived with
`- [x] 2.4 Live page: ... Changing a value and the H0 use were not exercised in
this run` and `外部行为: partial`; three of that wave's acceptance items (B3/B4/A4)
became bug cards within a day. The rule the repository already states —
`AGENTS.md` ("Report only checks actually run") and `openspec/AGENTS.md`
("skipped checks are named, never hidden") — has no detector: the gate only
proves the six Delivery Record fields are non-empty and not placeholders
(`checks/gates/openspec.mjs`). Naming an unrun check is honest and cheap; it must
also be blocking, or "named" is indistinguishable from "done".

## What Changes

- `checkChangeShape` fails an active change when `Delivery Record.未执行的检查`
  names one of its own task ids (for example `2.4`) whose box is `[x]`.
- `checkChangeShape` fails an active change when a `[x]` task's own text says
  `not exercised` / `not run` / `未跑`.
- `pnpm openspec:archive` refuses through the same gate error, naming the change
  and the id; archived history is not re-graded, so the 159 past archives stay
  green.
- 明确不做：does not ban `外部行为: partial` (a partial with a follow-up card is
  legal); does not require a live run for every change; does not touch product
  code, `specs/`, or `vendor/`.

## Capabilities

### New Capabilities

- none: the change grades repository tooling; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/gates/openspec.mjs` (the rule),
  `tests/checks/openspec-flow.test.mjs` and `tests/checks/archive-change.test.mjs`
  (fixtures).
- Compatibility: active changes only. The two in-flight changes
  (`h0-bind-order`, `session-binding-ownership`) stay green — neither names a
  task id in `未执行的检查` and neither has a `[x]` task claiming it did not run.
  Archived history is untouched by design.
- Acceptance: a fixture with `未执行的检查: 2.4 live page` and `[x] 2.4` fails and
  names `2.4`; the same fixture without that line passes; a `[x]` task saying
  `not exercised` fails.

## Decomposition

- source_issue: `2026-11-13-unrun-proof-closeout`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: three independently red behaviors — who may archive, whether a
  checker may pass on empty input, and whether a ui/skill seam carries a real
  entry. Owners and failure modes differ.
- not_split_because: the negative fixture built here is the one change 2/3 reuses;
  splitting again would fork it.
- landing_order: `closeout-evidence-gate` → `gate-vacuity` → `real-entry-evidence`

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: can a change archive while its record names its own unrun
  acceptance item?
- adjacent contracts: `openspec/AGENTS.md` closeout rules; `AGENTS.md` "report
  only checks actually run"; `issues-to-openspec` Delivery Record duty.
- evidence seam: `tests/checks/openspec-flow.test.mjs` (shape) and
  `tests/checks/archive-change.test.mjs` (the archive door).
- not in scope: the probe/CI side (change 3/3) and the gate-authoring convention
  (change 2/3).
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: the `pnpm openspec:check` error line and the archive refusal
- earliest capture layer: `checkChangeShape` (proposed → applied)
