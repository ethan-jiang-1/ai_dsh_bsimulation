# Proposal: 2026-10-23-cockpit-cta-tab-only

## Why

The live C2 E2E found the sidebar `Open full case` button is a dead control. It
calls `ctx.uiConversation.binding(sessionId).activate('bizsim-decision')`, which
adds the view to the session's active set but does not select the shell's
current view; the main pane stays Chat. The visible `Decision` tab works.
A control that promises a switch and does nothing is worse UX than no control.
Evidence:
[`2026-10-23-cockpit-v2-live`](../../../../_backlog/_archive/research/evidence/2026-10-23-cockpit-v2-live/README.md)
and [BUG-1](../../../../_backlog/_archive/bugs/2026-10-23-cockpit-open-full-case-cta.md).

## What Changes

- Remove the sidebar `Open full case` button and its `onOpen`/`activate` handler.
  The compact `Brief` keeps the call, crux, ask, and FINAL link; the visible
  `Decision` tab is the only way to the full case.
- Drop the now-unused `uiConversation` client inject; keep the
  `@deepseek-ai/dsh-client-ui-conversation` package edge for the view slot.
- Remove the unused `brief.open` locale copy.
- MODIFY the cockpit requirement: the sidebar SHALL NOT render a
  view-selection control; the `Decision` tab is the only selection path.
- Update the client contract test, `docs/design/40-cockpit.md`, and close BUG-1.

明确不做：no header action, no hidden DOM click, no shell fork, no second view
selector, no change to the view/tab rendering, the one store, or the projection.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: the sidebar no longer offers a view-selection control; the
  `Decision` tab is the selection path.

## Impact

- Owner files: `packages/bizsim-pack/src/client/client.js`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/design/40-cockpit.md`,
  `_backlog/bugs/2026-10-23-cockpit-open-full-case-cta.md`.
- Compatibility: the projection, the view, the tab, and the run bundles are
  unchanged; the sidebar loses a dead button. No vendor edit, no new state.
- Acceptance: the client test asserts no `Open full case`/`activate` in the
  sidebar and the tab registration remains; a live sidebar shows no dead
  control; `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-23-cockpit-open-full-case-cta`
- change_count: 1
- why_this_many: one UI contract change; the bug card's fix criteria.
- not_split_because: the control removal, the spec sentence, and the test are
  one small UX contract; splitting them would leave a dead control or a
  mismatched spec.
- landing_order: 3 (post-C2 follow-up)

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: is the visible `Decision` tab a better entry than a button
  that cannot select the view? yes.
- adjacent contracts: `decision-brief` (read only), `host-boundary` (no change)
- evidence seam: the live E2E report and BUG-1; the tab is already in the live
  screenshots
- not in scope: a header action, a DOM click on the tab, a shell change, a
  second selector, the projection
- triggered policies: none: no policy triggered; no vendor edit and no second
  state writer

## Approval

- approver: human: repository owner (session instruction "你自己决定",
  2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: no hidden DOM click, no shell fork, no new view selector; the
  `Decision` tab remains; the view and projection are unchanged.

## Routing

- level: L3
- owner files: as `## Impact`
- single home: `openspec/specs/cockpit/spec.md`; the client bundle for the
  surface
- discovery entry: BUG-1 → this change → the cockpit spec
- earliest capture layer: the client bundle and its contract test
