# Tasks

## 1. Shared Visualization Kit & `WhatIfLab`/`CashflowLab` Migration (`cockpit/decision-ui`)

- [x] 1.1 Red tests first: extend `tests/contracts/cockpit-studio.spec.ts` (5-engine interactive labs, dual numeric inputs, one-click stress provocation, waterfall/stacked-area SVG, `conditional_refs`, 3-way 5:5 parity) and `tests/contracts/dsh-plugin-lifecycle.spec.ts` (keyed `bizsim.studio.lab` 5 entries + 11 `tool.call.toolview` entries).
- [x] 1.2 Extract zero-dependency pure `--dsw-*` `packages/bizsim-pack/src/client/decision/chart-kit.tsx` (`StudioLabShell`, `DualControlSlider`, `SvgCartesianFrame`, `SvgWaterfallChart`, `SvgStackedAreaBand`) and update `studio.css`.
- [x] 1.3 Upgrade `WhatIfLab` (`studio-labs.tsx`) and `CashflowLab` (`cashflow-lab.tsx`) with `StudioLabShell` + dual inputs + one-click stress provocation, wire `renderFactorySlot('bizsim.studio.lab.host', ...)` into `dossier-sections.tsx` and `decision-studio.tsx`, and simplify `guide.tsx` now that all 5 labs mount interactively.

## 2. Three New Bilingual Interactive Labs & Keyed `bizsim.studio.lab` Registration (`cockpit/decision-ui`)

- [x] 2.1 Author `packages/bizsim-pack/src/client/decision/funnel-cohort-lab.tsx` (GMV->net-profit waterfall, unit-cohort cumulative contribution vs true net CAC payback cross, retention strip, `reverse_breakeven` badge, one-click stress, dual inputs).
- [x] 2.2 Author `packages/bizsim-pack/src/client/decision/inventory-wc-lab.tsx` (`SvgStackedAreaBand` inventory+prepay+AR vs peak NWC redline, stockout/slow-moving warning bar, one-click stress, dual inputs).
- [x] 2.3 Author `packages/bizsim-pack/src/client/decision/pricing-mix-lab.tsx` (`SvgWaterfallChart` pocket-price waterfall, SKU x Channel margin matrix flagging negative margins, closed-form breakeven lift gauge, one-click stress, dual inputs).
- [x] 2.4 Register all 5 labs as keyed `bizsim.studio.lab` slot entries in `packages/bizsim-pack/src/client/registration.tsx`, add key-symmetric bilingual copy (`dictionaries-{zh,en}-methods.ts`), and update `cockpit-client.spec.ts` CJK whitelist & `src/client/README.md`.

## 3. Program-Verified Calc & Methods Receipt Cards (`cockpit/live-ui`)

- [x] 3.1 Red tests first: extend `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, and `tests/contracts/dsh-whole-client-decision.vitest.ts` for `bizsim_methods` registration (`10 -> 11`), red/green KPI receipt cards, and `openCockpitTab`/`openDocument` CTAs.
- [x] 3.2 Upgrade `packages/bizsim-pack/src/client/expert/tool-views.tsx` and `registration.tsx` to register `bizsim_methods`, render program-verified KPI receipts on `bizsim_calc` & `bizsim_methods`, and wire `openCockpitTab(ctx.sidebarRight, 'brief')` + `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`.

## 4. Sighting, Live UI Sweep & Final Research Closure

- [x] 4.1 Rebuild pack/client/catalog (`pnpm build:pack && pnpm catalog:gen`), run `BSIM_TEST_WORKERS=2 pnpm test:client:whole`, `pnpm verify --strict-warnings`, and `BSIM_TEST_WORKERS=2 pnpm test`.
- [x] 4.2 Restart isolated dev GUI (`bash tools/dev/gui.sh restart --json --verify`), run `pnpm probe:ui-sweep -- --live` & `--matrix` plus 5-engine light/dark visual inspection (0 overflow, 0 crushed, 0 contrast failures, 0 console/HTTP errors, 0 committed `.png` files); archive research thread `2026-12-29-simulation-engine-architecture` immediately upon Issue 04 closeout.

## Delivery Record

- 外部行为: Adds zero-dependency `--dsw-*` visualization primitives (`chart-kit.tsx`), upgrades `WhatIfLab` & `CashflowLab`, adds interactive `FunnelCohortLab`, `InventoryWorkingCapitalLab`, and `PricingChannelMixLab`, mounts all 5 labs via keyed `bizsim.studio.lab` slots shared across Decision Desk & Guide with 3-way 5:5 parity, and upgrades `bizsim_calc`/`bizsim_methods` in `tool.call.toolview` into program-verified KPI receipt cards with real Brief/Scenarios CTAs.
- 影响面: `_backlog/issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md`, `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/src/client/contract/dictionaries-en-methods.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-methods.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/decision/chart-kit.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/funnel-cohort-lab.tsx`, `packages/bizsim-pack/src/client/decision/inventory-wc-lab.tsx`, `packages/bizsim-pack/src/client/decision/pricing-mix-lab.tsx`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `packages/bizsim-pack/src/client/intake/guide.tsx`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/client/registration.tsx`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`
- 验收面: L0
- 证据等级: deterministic test + visual sweep
- 失败类: browser / slot-contract / bilingual-parity / visual-layout / duplication
- 选层理由: Real in-process DSH `SlotRegistry` (`dsh-plugin-lifecycle.spec.ts`), 66-plugin whole-client assembly (`pnpm test:client:whole`), React interaction suites (`cockpit-studio.spec.ts`, `cockpit-expert-onboarding.spec.ts`), and live isolated dev GUI visual sweeps (`probe:ui-sweep`) verify every interactive SVG lab, keyed slot dispatch, and receipt card CTA end to end.
- 台阶: 4
- 实际跑了什么: `pnpm verify --strict-warnings` (PASS); `pnpm test:spec` (PASS); `pnpm test:e2e` (PASS); `pnpm test:checks` (PASS); `pnpm test:client:whole` (PASS); `pnpm test:page` (PASS)
- 证据坐标: `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `pnpm test:client:whole`, `pnpm probe:ui-sweep`
- 先红检查: Red-first assertions failed before wiring `rawInput`, `bizsim_methods` (`10 -> 11`), keyed `bizsim.studio.lab` 5:5 parity, and `chart-kit.tsx` deduplication (`10 -> 0` clones), then passed green after implementation.
- 未执行的检查: none
- 删除项: Retired closed 2-engine-only interactive dispatch and the temporary `SpecimenMethodKpiCard` text-table fallback in `guide.tsx` now that all 5 interactive labs mount via keyed `bizsim.studio.lab` slots.
- 归属文件: `_backlog/issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md`, `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/src/client/contract/dictionaries-en-methods.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-methods.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/decision/chart-kit.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/funnel-cohort-lab.tsx`, `packages/bizsim-pack/src/client/decision/inventory-wc-lab.tsx`, `packages/bizsim-pack/src/client/decision/pricing-mix-lab.tsx`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `packages/bizsim-pack/src/client/intake/guide.tsx`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/client/registration.tsx`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`

## Deviation Register

- none: implements Issue 04 (`2026-12-29-04-ux-v10-five-labs-and-calc-receipts`) per approved plan.
