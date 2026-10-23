# Tasks

## 1. Remove the dead control

- [ ] 1.1 Red test: the client bundle has no `Open full case`/`onOpen`/
  `activate` in the sidebar, the module inject has no `uiConversation`, and the
  `conversation.view` registration remains.
- [ ] 1.2 Implement: remove the button and its handler; drop the `uiConversation`
  inject and the unused `brief.open` locale keys; keep the FINAL link.
- [ ] 1.3 Live check: the sidebar Brief renders without the dead control; the
  `Decision` tab still opens the view.

## 2. Docs and closeout

- [ ] 2.1 Update `docs/design/40-cockpit.md` and the evidence note: the sidebar
  has no view-selection control; the tab is the path.
- [ ] 2.2 Update BUG-1 (`修复`, status `已落修`/`已修`) with the live check.
- [ ] 2.3 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [ ] 2.4 Archive; close BUG-1 with the change; scan triggers.

## Delivery Record

- 外部行为: pending
- 影响面: pending
- 实际跑了什么: pending
- 未执行的检查: pending

## Deviation Register

- none: pending implementation
