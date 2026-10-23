# Tasks

## 1. Brand slots

- [x] 1.1 Red test: the bundle registers `sidebar.brand.mark` and
  `sidebar.brand.name`; the mark uses `currentColor`; the source has no
  `document.title` and no hex.
- [x] 1.2 Implement the compass mark and `BizSim` name; register both slots at
  root scope; keep the host title and shell untouched.
- [x] 1.3 Live check: the dev Web GUI's top-left brand row shows the BizSim mark
  and name, expanded and collapsed; screenshot.

## 2. Docs and closeout

- [x] 2.1 Update `docs/design/40-cockpit.md` and the evidence note.
- [x] 2.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [x] 2.3 Archive; update the issue's `## 落地关联`; close it; scan triggers.

## Delivery Record

- 外部行为: the expanded sidebar and collapsed rail show a BizSim compass mark and the name `BizSim`; the host fallback "DSH Local Build" is replaced while the pack is active. The host document title is unchanged.
- 影响面: `src/client/client.js` (two root-scoped brand slots), `tests/contracts/cockpit-client.test.mjs`, `docs/design/40-cockpit.md`, the live evidence note, and the cockpit spec. No vendor edit, no shell fork, no title write.
- 实际跑了什么: client contract test 3/3; live dev GUI check: `DSH Local Build` absent from the body, `BizSim` present, expanded and collapsed rail screenshots, 0 console errors; `document.title` stayed host-owned; `pnpm verify` 9/9, `pnpm openspec:check` PASS, `pnpm test` passes.
- 未执行的检查: the browser-tab title is intentionally host-owned; no live zh brand check is needed because `BizSim` is locale-stable.

## Deviation Register

- none: public sidebar brand slots only; no projection, shell, or title change.
