# Proposal: 2026-10-30-spec-brief-panel

## Why

Three final clauses still drift from the code. The decision-brief source-map requirement repeats the FINAL-at-reviewed rule that `FINAL is the sole terminal deliverable` already owns. The expert-panel scenario calls `panel/brief.md` an "init scaffold", but init creates no such file. The decision-pack markers are paraphrases of the actual output (`旧版（schema < 9）`, `未就绪` with `- 缺：`, `未提供`).

## What Changes

- MODIFIED `FINAL carries a source map and settled judgments`: drop the duplicate FINAL timing sentence; the source-map and judgment rules stay.
- MODIFIED `The decision pack degrades explicitly instead of inventing`: name the markers the pack actually renders.
- MODIFIED `Rubric precedes verdicts` (expert-panel): the unfilled brief scenario no longer claims an init scaffold.
- 明确不做：不改 brief/pack/panel 代码，不改 gate，不新增 requirement，不动其他 capability。

## Capabilities

### New Capabilities

- none: both behaviors already have owners.

### Modified Capabilities

- `decision-brief`: two requirements lose a duplicate and a paraphrase.
- `expert-panel`: one scenario stops naming a scaffold that init does not create.

## Impact

- Owner files: `openspec/specs/decision-brief/spec.md`, `openspec/specs/expert-panel/spec.md`; all trace rows keep their titles.
- Compatibility: text-only alignment with `pack.mjs` and the brief gate; no runtime change.
- Acceptance: issue items 16 and 17 and the decision-pack marker borderline are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 8/8
- carried_issues: none
- why_this_many: the brief and panel are the last two capabilities; three blocks fit one change.
- not_split_because: the final brief, its degraded pack, and the panel brief are one delivery surface; splitting them would leave the reader with half the markers.
- landing_order: last; the prior seven changes own the protocol, gates, cockpit, basis, and legacy.

## Change Focus

- primary owner: `openspec/specs/decision-brief/spec.md`
- seam: protocol
- bounded question: which FINAL timing and marker text is current when the brief owns the call and the pack degrades?
- adjacent contracts: `FINAL is the sole terminal deliverable`; `pack.mjs` markers; `panel.mjs` brief gate.
- evidence seam: `tests/lib/gates/brief.test.mjs`, `tests/lib/core/pack.test.mjs`, `tests/lib/gates/panel.test.mjs`.
- not in scope: code, gates, and new markers.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per rule).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/decision-brief/spec.md`
- discovery entry: the decision-brief capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
