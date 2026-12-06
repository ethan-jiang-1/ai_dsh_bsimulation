# Tasks

## 1. Red regressions first (`tests/contracts/`)

- [x] 1.1 Add red regression for BUG-608 in `tests/contracts/dsh-whole-client.vitest.ts`: `SURFACE_CSS hides Settings Show coding view switch across all 8 DSH 0.2.2 built-in locales without hiding sibling General rows` (and CSS contract assertions in `tests/contracts/cockpit-surface.spec.mjs`).
- [x] 1.2 Add red regression for BUG-609 in `tests/contracts/dsh-whole-client.vitest.ts`: `SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer while keeping input controls intact` (and CSS contract assertion in `tests/contracts/cockpit-surface.spec.mjs`).
- [x] 1.3 Add red regression for BUG-610 in `tests/contracts/dsh-whole-client.vitest.ts`: `SURFACE_CSS allows Hero workspace row to wrap HeroOptionsEntry cleanly without clipping on narrow 390px viewports` (and CSS contract assertion in `tests/contracts/cockpit-surface.spec.mjs`).

## 2. Implementation & bundle rebuild

- [x] 2.1 Update `packages/bizsim-pack/src/client/shell.mjs` with the three semantic CSS fixes (8-locale `developerTools.title`, `[data-composer-dock] [data-composer-stat]`, scoped `.bsim-hero-options` `.heroWorkspaceRow`/`.heroOptions` wrapping + `.bsim-v7-card-title` flex gap).
- [x] 2.2 Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client` and verify all tests turn green.
- [x] 2.3 Record per-card reverse patches (`git diff -R`) and run `pnpm backlog:prove-red` RED → GREEN for BUG-608, BUG-609, and BUG-610.

## 3. Sighting

- [x] 3.1 Real entry: reload live DSH `0.2.2` Web GUI in headless Chrome and verify (a) Settings in Japanese (`日本語`) hides `コーディングビューを表示` while keeping General Settings rows visible, (b) non-blank live session hides `tok/s` and `缓存命中 %` below composer, and (c) `390×820` blank Hero with `casesCount > 0` wraps `HeroOptionsEntry` with `right <= 390` and zero horizontal scroll.
- [x] 3.2 Falsifier: verify `pnpm backlog:prove-red` for BUG-608, BUG-609, and BUG-610 each fail red on the reverse patch and pass green on the clean tree.

## Delivery Record

- 外部行为: `packages/bizsim-pack/src/client/shell.mjs` 净化规则补齐 DSH `0.2.2` 全 8 种内置语言下的 `DeveloperToolsRow` 隐藏、隐藏 `[data-composer-dock] [data-composer-stat]` 工程遥测药丸（`tok/s` / `缓存命中 %`），并为挂载 `.bsim-hero-options` 的 `.heroWorkspaceRow`/`.heroOptions` 增加响应式折行与 `.bsim-v7-card-title` 图标间距，消除 `390×820` 窄屏右裁切与横向溢出。
- 影响面: `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-surface.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: browser UI chrome purification & narrow viewport layout
- 选层理由: `tests/contracts/dsh-whole-client.vitest.ts` mounts the real 66-plugin DSH `0.2.2` client roster + `SURFACE_CSS` stylesheet in-process with computed style checks, catching CSS selector mismatches against real DSH DOM without flaky browser startup; live Chrome re-verification confirms real `390×820` pixel geometry.
- 台阶: 4 (REAL composition) + 2 (behaviour spec)
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `pnpm test:client:whole` (17/17 passed), `pnpm test:page` (`dom-replay` all views ok), `node --test tests/contracts/cockpit-surface.spec.mjs` (11/11 passed), live headless Chrome on DSH `0.2.2-rc.5` (`390×820` Hero `allWithin390: true, rowScrollOverflow: 0`, Settings `ja` `rowDisplay: none`, non-blank Chat/Decision Studio zero `[data-composer-stat]` leaks), `pnpm backlog:prove-red` x3
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts` (3 new `SURFACE_CSS` tests), `tests/contracts/cockpit-surface.spec.mjs`
- 先红检查: 3/3 new `SURFACE_CSS` tests failed RED before `shell.mjs` edit (`BUG-608`: `ja` `expected 'block' to be 'none'`; `BUG-609`: `expected 'inline' to be 'none'`; `BUG-610`: `expected 'nowrap' to be 'wrap'`), then all 3 passed GREEN after fix + `pnpm backlog:prove-red` verified RED→GREEN for BUG-608/609/610.
- 未执行的检查: none

## Deviation Register

- none: all fixes stay strictly within `packages/bizsim-pack/src/client/shell.mjs`, `client/client.js`, and contract tests.
