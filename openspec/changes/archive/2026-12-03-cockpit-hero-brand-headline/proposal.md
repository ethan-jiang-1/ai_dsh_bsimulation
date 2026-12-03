# Proposal: cockpit-hero-brand-headline

<!-- If this change records a durable decision, add one row to docs/reference/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

## Why

When BizSim is installed in DSH Web, the sidebar already displays `BizSimMark` + `BizSim`, and `conversation.hero.brand.mark` replaces the swimming fish with `BizSimMark`, but the blank-session Hero screen still renders DSH's hardcoded `t('hero.headline')` (`探索未至之境` / `Into the Unknown`) and `t('hero.preview')` (`预览版` / `Preview`). `vendor/dsh` is strictly read-only (`CHARTER.md` §1) and `ui-conversation` exposes no hero title/badge slot, `LocaleRuntime.register` throws on duplicate `(ns, locale)` registration, and `conversation.composer` skips cold-start `sessionId === undefined` (`fallbackOnly: true`). We need to customize the blank-session Hero headline and badge to BizSim bilingual copy without modifying `vendor/dsh/`.

## 可观察断言

- 入口: DSH Web 首屏（未发送消息的空白会话 / Hero 阶段）与客户端模块 `packages/bizsim-pack/src/client/{registration.mjs,helpers.mjs,shell.mjs,dictionaries-zh.mjs,dictionaries-en.mjs}`
- 看到: `conversation.hero.brand.mark` 渲染 `BizSimMark` 与双语标题组（中文：`商业推演工作台` + `BizSim`；英文：`Business Simulation` + `BizSim`），同时通过 `[data-slot="conversation.hero.brand.mark"]` 锚点 CSS 隐藏紧邻的宿主 `.titleGroup`（`display: none`），使视觉与无障碍树中均不再出现 `探索未至之境` / `预览版`（`Into the Unknown` / `Preview`）；插件 `dispose()` 时卸载样式与槽位并完整恢复宿主原貌。
- 反例: 若删除 `SURFACE_CSS` 中隐藏 `[data-slot="conversation.hero.brand.mark"]` 相邻兄弟的规则或删掉 `BizSimHeroMark` 的 `hero.headline`/`hero.badge` 渲染，客户端测试、whole-client Vitest 装配测试与真实浏览器 E2E 检查均必须变红。

## What Changes

- Register a dedicated `BizSimHeroMark` component for `conversation.hero.brand.mark` (`priority: -1`) while keeping `BizSimMark` unchanged for `sidebar.brand.mark`.
- Render localized `hero.headline` (`商业推演工作台` / `Business Simulation`) and `hero.badge` (`BizSim` / `BizSim`) inside `BizSimHeroMark` wrapped in `[data-bizsim-hero-mark]` with `display: contents`.
- Add `[data-slot="conversation.hero.brand.mark"]` anchor-scoped CSS in `SURFACE_CSS` (`shell.mjs`) to lay out the custom headline/badge inline with `HeroShell`'s flex headline and hide the host's adjacent `.titleGroup` (`display: none`) without editing `vendor/dsh/`.
- Add `hero.headline` and `hero.badge` keys to `dictionaries-zh.mjs` and `dictionaries-en.mjs` (preserving the 400-line per-module budget) and rebuild `packages/bizsim-pack/client/client.js`.
- 明确不做：No edits to `vendor/dsh/`, no `document.title` takeover (stays owned by DSH `AppFrame`), no `ctx.locale` private `dicts` monkey-patching, no global `MutationObserver`, and no changes to `sidebar.brand.*` or `tools/build/client.mjs` loader imports.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: extend `Client uses DSH native primitives, brand identity, and accessible responsive layout` to cover blank-session Hero brand headline & badge replacement via `conversation.hero.brand.mark` and `[data-slot]` anchor CSS without modifying `vendor/dsh`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `docs/reference/spec-trace.md`
- Compatibility: Preserves `{ apply, inject }` exports, `require` edges (`['react', '@deepseek-ai/dsh-client-ui-primitives']`), 400-line per-module budget, sidebar brand identity (`BizSimMark` + `BizSim`), and clean `dispose()` restoration.
- Acceptance: `cockpit-client.spec.mjs`, `cockpit-surface.spec.mjs`, `client-modules.spec.mjs`, `dsh-plugin-lifecycle.spec.mjs`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:page:dsh`, live Chrome CDP E2E (`1280x820` + `390x844`), `pnpm coverage:gate`, and `pnpm verify:fast` PASS; clean-tree `pnpm export-dist && pnpm test:mutants --record-baseline && pnpm verify --strict-warnings` run at closeout.

## Decomposition

- source_issue: `2026-12-03-hero-brand-headline`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract — extending BizSim brand identity in `cockpit/ui` from the sidebar into the blank-session Hero headline without touching `vendor/dsh`
- not_split_because: Hero component, `SURFACE_CSS` hiding/layout rules, bilingual dictionary keys, and contract/E2E tests form one atomic `cockpit/ui` behavior delta
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`
- seam: ui
- bounded question: Replace DSH's hardcoded blank-session Hero headline and preview badge with BizSim bilingual branding without modifying `vendor/dsh` or breaking slot lifecycle, accessibility, or responsive layout.
- adjacent contracts: `cockpit/ui::Every cockpit string is bilingual and key-complete`, `cockpit/ui::Client plugin activates safely on strict Cordis contexts and cleans up on dispose`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, live DSH Web GUI E2E
- not in scope: `vendor/dsh/`, `document.title`, `sidebar.brand.*`, `tools/build/client.mjs`
- triggered policies: `docs/architecture/cockpit-copy.md`, `CHARTER.md` §1 & §10

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/helpers.mjs`
- discovery entry: `tests/contracts/cockpit-client.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
