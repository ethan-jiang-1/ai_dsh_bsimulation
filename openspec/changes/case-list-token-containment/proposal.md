# Proposal: case-list-token-containment

## Why

`BUG-766`: one unbroken token in a case title inflates the Cases list. The card's
CSS landed with `artifact-fact-propagates-to-views` (`.bsim-list` track
`minmax(0,1fr)`, `.bsim-case{min-width:0}`, title `overflow-wrap:anywhere`), but the
card was deliberately left `已落修` and **not closed**: no runnable observation of
the layout existed.

Two measured attempts to observe it failed, and both results are recorded:

- the `surfaceMatrix` card cannot reproduce it — `.bsim-case-question-title`
  carries `-webkit-line-clamp` + `overflow:hidden`, and the matrix wrapper already
  sets `min-width:0`, so `cardOverflows` stays `[]` with and without the CSS;
- `pnpm test:page` exits 0 both ways for the same reason.

So this change exists for one thing: a **desktop Cases surface** that renders the
real list at 1280×900 and observes `.bsim-cases-master`'s `clientWidth/scrollWidth`
plus each row's action-button right edge. The CSS is already in the tree; this
change owes its proof.

## 可观察断言

- 入口: the cockpit Cases surface a manager opens at 1280×900, with a case whose
  title is 400 unbroken characters.
- 看到: the list has no horizontal overflow and every row's open action sits inside
  the viewport; the 390 view and ordinary titles are unchanged.
- 反例: removing the three CSS rules makes the new surface's `zeroMasterOverflow`
  check false (the matrix cannot show this, which is why this surface exists).

## What Changes

- A standalone `casesLongTokenReplay` view at 1280×900 that renders the real Cases
  list and reports the master's widths, right edge, row-button count, and title
  length; the three earlier ideas of reusing the matrix or the 390 view are
  recorded as unable to observe the defect.
- Wire it in the three places the other views use (`VALID_VIEWS`, the `want()` map,
  the destructured return).
- 明确不做：no CSS change (already landed), no new gate.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/e2e/dom-replay.ts`, `probes/e2e/dom-replay-geometry.ts`,
  `tests/checks/e2e/dom-replay-geometry.test.ts`.
- Compatibility: the probe gains a view; `test:page` gains one surface.
- Acceptance: the new surface goes red when the CSS rules are removed and green
  with them.

## Decomposition

- source_issue: `BUG-766-cases-long-token-overflow`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one missing observation; the CSS is already in the tree.
- not_split_because: nothing else shares this surface.
- landing_order: 5/5

## Change Focus

- primary owner: `probes/e2e/dom-replay.ts` (the surface that renders the real list)
- seam: ui
- bounded question: what renders the desktop Cases list and can measure its width?
- adjacent contracts: `cockpit/ui` (Cases hub layout)
- evidence seam: the real client bundle in a real browser at 1280×900
- not in scope: CSS changes, new gates
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/dom-replay.ts`
- discovery entry: `pnpm test:page`
- earliest capture layer: the matrix/desktop surface in a real browser
