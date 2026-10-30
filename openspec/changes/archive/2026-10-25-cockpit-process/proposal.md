# Proposal: cockpit-process

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The process tab no longer renders gate names and results in the
> main list; the later executive cockpit folds gate detail. The process
> document and the no-answer-control rule survive. See [STATUS.md](../STATUS.md).


## Why

The cockpit shows `basis: ran / panel: ran` and almost nothing else. The run
bundle already carries the production story: 8 phases, gate results and attempts,
three panel lenses with dissent, PEV findings, seven HITL records, 100+ check
records, scope (`simulated operator`), gaps, and reopen triggers. Without them
the case reads as "a model gave an answer", not as a governed simulation.

## What Changes

- Add a bounded process document to the existing `/bizsim/projection` route
  behind `?detail=process`: phase states, gate results, verdicts with dissent,
  PEV summary, HITL records, check history, scope, truncation flag, `errors[]`.
- Add one `bizsim-process` right-sidebar tab: vertical phase rail, then a
  credibility board (lenses, PEV, HITL, checks, scope, gaps, FINAL) reusing
  `CockpitShell`, `Section`, `Tag`, and the `bsim-*` tokens.
- Keep one read path and one store; the detail is lazy and fetched only while
  the tab is visible or focused.
- 明确不做：DAG/graph library、模型身份、second `/bizsim/workflow` route、
  approve/answer 控件、117 条 check 首屏刷屏、第二套样式、写 run 文件。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: a bounded process document and a read-only, auditable process tab.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/projection.mjs` (detail helper),
  `packages/bizsim-pack/src/cockpit/routes.mjs` (`detail=process`),
  `packages/bizsim-pack/src/client/client.js` (tab + store entry),
  `tests/lib/cockpit-process.test.mjs`, `tests/contracts/cockpit-client.test.mjs`,
  `docs/design/40-cockpit.md`, and live evidence.
- Compatibility: the base projection shape and its 2s poll are unchanged; the
  process detail is additive and lazy; run bundles are read-only; no second
  route, no write path, no vendor edit.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; live
  rail/board at 320/390/575/920, light/dark, keyboard, reduced motion.

## Decomposition

- source_issue: `cockpit-process-view`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one read-only data contract plus one tab on the same capability;
  the tab is useless without the document and the document has no second consumer.
- not_split_because: data, rail, and board share one phase model and one bound;
  splitting would duplicate the model and the truncation rules.
- landing_order: after `cockpit-surface` (landed 2026-10-25); before the
  `run-gates` split, which it cites generically today.

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: can the cockpit show how the conclusion was produced from
  the bundle without a second route, a second style system, or a write path?
- adjacent contracts: `run-protocol` (phase/state words, read-only),
  `legacy-runs` (legacy fixture), `decision-brief` (FINAL link only)
- evidence seam: a pure `buildProcessDetail` plus CDP on the dev GUI
- not in scope: graph canvases, model identity, HITL answering, run writes
- triggered policies: none: no protected surface touched

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/` for data, the client bundle for
  the tab
- discovery entry: the right-sidebar Start guide, third capsule
- earliest capture layer: a keyless contract test on the bounded document
