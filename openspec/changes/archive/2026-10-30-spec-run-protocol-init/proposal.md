# Proposal: 2026-10-30-spec-run-protocol-init

## Why

Two `run-protocol` clauses still disagree with the landed protocol. Discovery still names a three-step resolver although `deployment` owns the four-step one (explicit root → `BSIM_CASES` → setup record → `./runs`, D71). The H0 cover-question requirement still says H0 replaces the pending question, while D84 and the init code preserve the submitted question and keep it `(H0 pending)` until an explicit `frame_run confirm`.

## What Changes

- MODIFIED `A case entry and discovery are relocatable`: delegate case-root resolution to `deployment` instead of restating three steps.
- MODIFIED `The H0 question is the cover question`: init seeds the submitted question or a pending placeholder; only `frame_run confirm` at `intake` records the exact question; the list shows `(H0 pending)` until then.
- 明确不做：不改 `bsim init`/`bsim list` 代码，不改 phase graph，不新增 requirement，不动其他 capability。

## Capabilities

### New Capabilities

- none: the behavior already has an owner.

### Modified Capabilities

- `run-protocol`: two requirements delegate discovery and align H0 pending with D84.

## Impact

- Owner files: `openspec/specs/run-protocol/spec.md`; the trace rows keep both requirement names.
- Compatibility: text-only alignment with D71/D84; no state, phase, or CLI change.
- Acceptance: issue items 8 and 22 are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 3/8
- carried_issues: none
- why_this_many: the two clauses share the init/list boundary and fit one capability with two requirement blocks.
- not_split_because: both describe what `init` records and what `list` reads before H0; splitting them would leave the same read path with two owners.
- landing_order: after `2026-10-30-spec-deployment-data`; before the run-gates, cockpit, basis, legacy, and brief changes.

## Change Focus

- primary owner: `openspec/specs/run-protocol/spec.md`
- seam: protocol
- bounded question: what does `init` record for the decision question, and who owns case-root discovery on `list`/`index`?
- adjacent contracts: `deployment` `Case-root discovery consults the setup record`; `H0 writes a confirmed frame` in the same spec; `tests/cli/runs.test.mjs` and `tests/lib/state/navigation.test.mjs`.
- evidence seam: `init preserves the submitted question but lists it as pending before H0 confirmation` and the existing trace rows.
- not in scope: code changes, phase changes, and new requirements.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per read path).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: the run-protocol capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
