# Tasks

## 1. Remove the dead control

- [x] 1.1 Red test: the client bundle has no `Open full case`/`onOpen`/
  `activate` in the sidebar, the module inject has no `uiConversation`, and the
  `conversation.view` registration remains.
- [x] 1.2 Implement: remove the button and its handler; drop the `uiConversation`
  inject and the unused `brief.open` locale keys; keep the FINAL link.
- [x] 1.3 Live check: the sidebar Brief renders without the dead control; the
  `Decision` tab still opens the view.

## 2. Docs and closeout

- [x] 2.1 Update `docs/design/40-cockpit.md` and the evidence note: the sidebar
  has no view-selection control; the tab is the path.
- [x] 2.2 Update BUG-1 (`修复`, status `已落修`/`已修`) with the live check.
- [x] 2.3 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [x] 2.4 Archive; close BUG-1 with the change; scan triggers.

## Delivery Record

- 外部行为: the sidebar Brief no longer renders `Open full case`; the visible `Decision` tab is the only path to the full case. The view, tab, one store, and projection are unchanged.
- 影响面: `src/client/client.js` (control and unused `uiConversation` inject removed), `tests/contracts/cockpit-client.test.mjs`, `docs/design/40-cockpit.md`, the live evidence note, and BUG-1. No vendor edit; no new state.
- 实际跑了什么: the client contract test 3/3; a post-fix live check (no `Open full case`; `Decision` tab renders; 0 console errors; `sidebar-1280-no-cta.png`, `decision-1280-postfix.png`); `pnpm verify` 9/9; `pnpm openspec:check` PASS; `pnpm test` passes.
- 未执行的检查: the live zh-CN and full keyboard-only pass remain unproven from the C2 evidence; this change does not touch them.

## Deviation Register

- none: the change removes a dead control; no data, projection, or shell behavior changed.
