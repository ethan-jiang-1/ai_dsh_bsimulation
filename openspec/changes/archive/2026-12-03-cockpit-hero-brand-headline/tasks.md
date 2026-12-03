# Tasks

## 1. Hero brand headline override and tests

- [x] 1.1 Write failing red tests first in `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, and `tests/contracts/dsh-whole-client.vitest.ts` asserting `hero.headline`/`hero.badge` bilingual keys, `BizSimHeroMark` rendering in `conversation.hero.brand.mark`, `[data-slot="conversation.hero.brand.mark"]` CSS rules in `SURFACE_CSS`, and host `.titleGroup` hiding in real `EmptyHero` DOM.
- [x] 1.2 Implement `hero.headline` and `hero.badge` in `dictionaries-zh.mjs` / `dictionaries-en.mjs` (<=400 lines), `BizSimHeroMark` in `helpers.mjs`, slot wiring in `registration.mjs`, and anchor CSS rules in `shell.mjs`, then rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`.
- [x] 1.3 Update `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `packages/bizsim-pack/CHANGELOG.md`, and `packages/bizsim-pack/src/client/README.md`.

## 2. Sighting & End-to-End Verification

- [x] 2.1 Real entry: start isolated dev GUI (`bash tools/dev/gui.sh --restart --json --verify`) and run headless Chrome CDP verification against the live DSH Web page (`1280x820` `zh` + `390x844` narrow viewport) confirming `商业推演工作台` + `BizSim` (`Business Simulation` + `BizSim` in `en`) render cleanly and `探索未至之境` / `预览版` have `display: none` (`offsetParent === null`), plus run `pnpm test:page` and `pnpm test:page:dsh`.
- [x] 2.2 Falsifier: prior to implementation, new assertions in `cockpit-client.spec.mjs`, `cockpit-surface.spec.mjs`, and `dsh-whole-client.vitest.ts` failed RED; after implementation all pass GREEN.

## Delivery Record

- 外部行为: Blank-session DSH Web Hero renders BizSim's bilingual headline (`商业推演工作台` / `Business Simulation`) and `BizSim` badge instead of DSH's default `探索未至之境 预览版` (`Into the Unknown Preview`) without editing `vendor/dsh/`.
- 影响面: `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/CHANGELOG.md`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/test/suite-census.json`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: browser CSS selector mismatch / React slot wiring / bilingual dictionary key mismatch / dispose leak
- 选层理由: `cockpit-client.spec.mjs` + `cockpit-surface.spec.mjs` cover dictionary parity, slot render, and token CSS; `dsh-whole-client.vitest.ts` exercises real `vendor/dsh` `EmptyHero` + `SlotOutlet` + `LocaleRuntime` assembly in jsdom; live Chrome CDP on `gui.sh` + `dsh-page.mjs` proves real CSS `:has()` + `display: none` layout and visibility end-to-end in a real browser.
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `cockpit-client.spec.mjs`, `cockpit-surface.spec.mjs`, `client-modules.spec.mjs`, `dsh-plugin-lifecycle.spec.mjs`, `pnpm test:bilingual`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:page:dsh`, headless Chrome CDP live GUI (`1280x820` + `390x844`), `pnpm test:coverage` (227/230 passed; 3 dirty-tree cut/baseline checks await clean-tree `export-dist` + `test:mutants --record-baseline`), `pnpm coverage:gate`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs :: conversation.hero.brand.mark renders BizSimMark and localized hero title/badge while sidebar.brand.mark stays mark-only`; `tests/contracts/cockpit-surface.spec.mjs :: the surface stylesheet is token-only, focus-visible, and motion-aware`; `tests/contracts/dsh-whole-client.vitest.ts`; `runtime/e2e/hero-brand-check/{hero-zh.png,hero-390.png}`; `runtime/e2e/dsh-page/report.json`
- 先红检查: `cockpit-client.spec.mjs` (2 fails: `hero.headline`, `data-bizsim-hero-mark`), `cockpit-surface.spec.mjs` (1 fail: `SURFACE_CSS` missing `[data-slot="conversation.hero.brand.mark"]`), `dsh-whole-client.vitest.ts` (1 fail: `heroSlot?.querySelector('[data-bizsim-hero-mark]')` null) before client changes.
- 未执行的检查: none

## Deviation Register

- none: `conversation.hero.brand.mark` + `[data-slot]` CSS sibling hide | `EmptyHero.tsx` lacks a dedicated `conversation.hero.title` slot and `vendor/dsh` is read-only (`CHARTER.md` §1); tracked in `D153` to retire when upstream DSH adds a hero title slot.
