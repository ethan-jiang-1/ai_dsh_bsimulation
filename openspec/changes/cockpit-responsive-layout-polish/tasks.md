# Tasks

## 1. Polish responsive SURFACE_CSS and detail header containment

- [x] 1.1 Write red test `SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow` in `tests/contracts/cockpit-surface.spec.mjs`
- [x] 1.2 Update `SURFACE_CSS` in `packages/bizsim-pack/src/client/shell.mjs` and `CaseDetailPane` header wrapping in `packages/bizsim-pack/src/client/surfaces/cases.mjs`, then rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: `Cases` header buttons, search bar, normal-flow footer, narrow split header/tabs, and mobile 390px viewports render cleanly without wrap/clipping/overlap
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-289-layout-narrow-button-wrap-sticky-footer-overlap` and verify RED then GREEN

## Delivery Record

- 外部行为: `.bsim-button` 禁止竖直折字与挤压，`.bsim-search-row` 撑满搜索框宽度，`.bsim-footer` 回归正常文档流避免遮挡与底色冲突，`.bsim-header-*`/`.bsim-seg-tab` 在窄分屏不重影不截断字，`@media (max-width: 820px)` 移动端零横向溢出并支持滚动。
- 影响面: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-surface.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-shell.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-surface.spec.mjs` (`SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow`)
- 先红检查: RED observed (`buttons must never wrap vertically or shrink`), re-verified via `pnpm backlog:prove-red BUG-289-layout-narrow-button-wrap-sticky-footer-overlap`
- 未执行的检查: none (L0 responsive stylesheet contract scope)

## Deviation Register

- none: confined to `SURFACE_CSS` and `CaseDetailPane` container layout without touching `SHELL` scroll invariants.
