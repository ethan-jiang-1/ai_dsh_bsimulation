# Tasks

## 1. Surface CSS layout fix

- [x] 1.1 Add RED regression test `tests/contracts/cockpit-shell.spec.mjs :: segmented tabs stay single-line and SurfaceHeader title wraps cleanly under narrow split pane`
- [x] 1.2 Update `SURFACE_CSS` in `packages/bizsim-pack/src/client/shell.mjs` and rebuild `packages/bizsim-pack/src/client/client.js`
- [ ] 1.3 Add `docs/reference/spec-trace.md` row for `cockpit`

## 2. Sighting

- [x] 2.1 Real entry: narrow right-sidebar `BizSim` cockpit pane (`260px`–`320px`) viewing `过程` / `Brief` / `Settings`; contract verified via `cockpit-shell.spec.mjs` + `cockpit-surface.spec.mjs`
- [ ] 2.2 Falsifier: reverse patch on `packages/bizsim-pack/src/client/shell.mjs` + `client.js` via `pnpm backlog:prove-red BUG-305-narrow-cockpit-segmented-tabs-wrap-and-header-truncates`

## Delivery Record

- 外部行为: 窄分栏下的顶部 `SegmentedTabs` 保持单行可横向滚动，`SurfaceHeader` 短标题不再被压缩成 `过..`。
- 影响面: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-shell.spec.mjs`, `docs/reference/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && node --test tests/contracts/cockpit-shell.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs && pnpm typecheck`
- 证据坐标: `tests/contracts/cockpit-shell.spec.mjs` :: `segmented tabs stay single-line and SurfaceHeader title wraps cleanly under narrow split pane`
- 先红检查: `node --test tests/contracts/cockpit-shell.spec.mjs` (1 fail before fix)
- 未执行的检查: full Chrome width screenshot waits for `BUG-302` live Chrome pass

## Deviation Register

- none: scoped to `SURFACE_CSS` layout rules without touching host primitives
