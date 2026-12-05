# Proposal: fix-cockpit-narrow-layout-and-keyboard-focus

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Two accessibility and narrow-layout defects remained in Cockpit UI controls:
1. `BUG-577`: `.bsim-doc-actions-bar` forced `flex-wrap: nowrap; flex-shrink: 0` with `flex-shrink: 0` on its buttons in `packages/bizsim-pack/src/client/studio-styles.mjs`, pushing the `Copy one-pager decision brief` button off-screen under a 390px split document header.
2. `BUG-578`: `AskOptions` in `packages/bizsim-pack/src/client/primitives.mjs` swapped distinct `key: 'more'` / `key: 'less'` `<DshButton>` nodes on toggle without retaining a `buttonRef` or handling `Escape`, dropping focus to `document.body` and ignoring `Escape` collapse.

## 可观察断言

- 入口: Split-pane document header (`sidebar.right.tab.document.actions` in `packages/bizsim-pack/src/client/studio-styles.mjs` / `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`) and `AskOptions` (`packages/bizsim-pack/src/client/primitives.mjs`)
- 看到: At 390px split width (195px header), `.bsim-doc-actions-bar` wraps/shrinks cleanly inside header bounds (`scrollWidth <= clientWidth` and every button inside viewport, verified in Chrome via `pnpm test:page`); `AskOptions` keeps one persistent keyed button with `buttonRef` across expand/collapse and collapses + refocuses on `Escape`.
- 反例: Revert `.bsim-doc-actions-bar` to `flex-wrap: nowrap; flex-shrink: 0` or restore swapped `'more'`/`'less'` keys without `Escape`/`buttonRef`; `tests/contracts/cockpit-client.spec.mjs` turns red (`pnpm backlog:prove-red`).

## What Changes

- Enable wrapping, `flex-shrink: 1`, `min-width: 0`, `max-width: 100%`, text ellipsis truncation, and `@media (max-width: 480px)` compact button sizing for `.bsim-doc-actions-bar` in `packages/bizsim-pack/src/client/studio-styles.mjs`.
- Add `evaluateDocActionsGeometry` and real Chrome `390px` split document header verification inside `probes/e2e/dom-replay.mjs` and `tests/checks/e2e/dom-replay-geometry.test.mjs`.
- Keep one persistent `key: 'ask-fold'` `<DshButton buttonRef={toggleRef}>` in `packages/bizsim-pack/src/client/primitives.mjs` (`DshButton` in `packages/bizsim-pack/src/client/dsh-primitives.mjs` also forwards `onKeyDown`) and add container `Escape` handling returning focus to `toggleRef.current`.
- 明确不做：Does not alter desktop >480px button labels, `CaseDocActions` clipboard/navigation semantics, or `vendor/dsh/`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `probes/e2e/dom-replay.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-577-narrow-doc-actions-offscreen.md`, `_backlog/bugs/BUG-578-ask-fold-focus-loss-and-escape.md`
- Compatibility: Backwards-compatible CSS responsiveness and DOM focus preservation; existing `aria-expanded` selectors and doc-action buttons unchanged.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `pnpm test:page`, `pnpm test:bilingual`.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-577-narrow-doc-actions-offscreen`
- change_count: 1
- this_change: none
- carried_issues: `BUG-578-ask-fold-focus-loss-and-escape`
- why_this_many: Both bugs fall under Cockpit narrow-viewport reachability & keyboard focus accessibility (`cockpit/ui::Client uses DSH native primitives, brand identity, and accessible responsive layout`).
- not_split_because: Both are localized client UI/style fixes bundled together into `packages/bizsim-pack/client/client.js` and tested in `tests/contracts/cockpit-client.spec.mjs`.
- landing_order: Write RED contract tests first, apply responsive `.bsim-doc-actions-bar` styles + persistent `AskOptions` `buttonRef`/`Escape`, rebuild `client.js`, add real Chrome 390px doc-actions replay + geometry unit test, verify `pnpm test:page` and `prove-red`, review, and archive.

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`
- seam: ui
- bounded question: Do split doc-actions stay cleanly inside a 390px viewport and does `AskOptions` retain focus on toggle + close cleanly on `Escape`?
- adjacent contracts: `cockpit/projection`
- evidence seam: L1 in-process component/CSS contract tests in `tests/contracts/cockpit-client.spec.mjs` + L2 real Chrome 390px replay in `probes/e2e/dom-replay.mjs`
- not in scope: Changing button labels above 480px or modifying `vendor/dsh/` host header components
- triggered policies: none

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
- single home: `openspec/changes/fix-cockpit-narrow-layout-and-keyboard-focus/`
- discovery entry: `docs/architecture/cockpit.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
