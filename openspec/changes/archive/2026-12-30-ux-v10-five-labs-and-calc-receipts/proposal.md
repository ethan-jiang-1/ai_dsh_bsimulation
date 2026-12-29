# Proposal: ux-v10-five-labs-and-calc-receipts

## Why

Issues 01–03 landed the 5-engine deterministic kernel, Lead engine discovery & pocket elicitation, generalized 5-engine host projections, 5 validated 14-gate SMB specimens, and the root-scoped DSH `SlotFactory` `'bizsim.studio.lab.host'`. Two final UX gaps remain to complete UX v10:

1. Decision Studio and the Guide showcase still render only `WhatIfLab` and `CashflowLab` via a closed 2-engine `STUDIO_LABS` map; `funnel-cohort`, `inventory-working-capital`, and `pricing-channel-mix` fall back to read-only text tables instead of interactive read-only SVG sandboxes with dual slider+numeric inputs and one-click stress provocation buttons.
2. In-conversation `tool.call.toolview` registers only 6 typed tools (missing `bizsim_methods`) and renders `bizsim_calc` as a plain text summary without "Program-verified" KPI receipt cards or one-click navigation to the Decision Brief and `scenarios/SCENARIOS.md`.

## 可观察断言

- 入口: BizSim Decision Studio (`DecisionView`), Guide 5-engine showcase (`GuidePage`), and in-conversation `tool.call.toolview` (`bizsim_calc`, `bizsim_methods`), plus `pnpm probe:ui-sweep`.
- 看到: All 5 interactive read-only labs (`WhatIfLab`, `CashflowLab`, `FunnelCohortLab`, `InventoryWorkingCapitalLab`, `PricingChannelMixLab`) mount via keyed `bizsim.studio.lab` slots in 5:5 parity with `SharedMethodRegistry` and `NodeMethodRegistry`, share zero-dep `--dsw-*` `chart-kit.tsx` primitives with dual slider+numeric inputs, one-click stress provocation, and `conditional_refs` chips across both Decision Desk and Guide; `tool.call.toolview` mounts 11 entries (including `bizsim_methods`) and renders `bizsim_calc` / `bizsim_methods` as bilingual program-verified KPI receipt cards whose CTAs call `openCockpitTab(ctx.sidebarRight, 'brief')` and `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`.
- 反例: Any registered method lacks a keyed `bizsim.studio.lab` entry; any lab or SVG uses `#hex` colors, triggers disk writes, misses bilingual keys, leaks literal CJK outside zh dictionaries, or causes `pnpm dup` clones; `tool.call.toolview` misses `bizsim_methods` or calls nonexistent `openView` / fake DOM clicks; `probe:ui-sweep` finds layout/contrast regressions.

## What Changes

- Extract zero-dependency pure `--dsw-*` shared primitives in `packages/bizsim-pack/src/client/decision/chart-kit.tsx` (`StudioLabShell`, `DualControlSlider`, `SvgCartesianFrame`, `SvgWaterfallChart`, `SvgStackedAreaBand`) and upgrade `WhatIfLab` & `CashflowLab` with dual numeric inputs and one-click stress provocation.
- Author 3 concise bilingual labs reusing `chart-kit.tsx`: `FunnelCohortLab`, `InventoryWorkingCapitalLab`, and `PricingChannelMixLab`; register all 5 labs on keyed `bizsim.studio.lab` slots in `registration.tsx`, unify `DecisionView` (`dossier-sections.tsx`) and `GuidePage` (`guide.tsx`) onto `renderFactorySlot('bizsim.studio.lab.host', ...)` (retiring `SpecimenMethodKpiCard`), and enforce 3-way 5:5 parity.
- Register `bizsim_methods` on `tool.call.toolview` (`10 -> 11` entries) and upgrade `bizsim_calc` & `bizsim_methods` in `src/client/expert/tool-views.tsx` into bilingual program-verified KPI receipt cards with real `openCockpitTab` and `openDocument` CTAs.
- Add key-symmetric bilingual copy (`dictionaries-{zh,en}-methods.ts`), update `src/client/README.md`, rebuild pack/client/catalog, run `probe:ui-sweep` visually across light/dark themes, and archive `_backlog/research/2026-12-29-simulation-engine-architecture/` upon Issue 04 closeout.
- 明确不做：No edits to `vendor/dsh/` (`R-001`); no third-party charting packages (`R-003`); no case file writes from Cockpit (`R-037`); no committed `.png` screenshot files.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/decision-ui`: Extend Decision Studio lab contract to mount all 5 interactive read-only labs via keyed `bizsim.studio.lab` slots on `chart-kit.tsx` primitives with dual inputs, one-click stress provocation, `conditional_refs`, and 3-way 5:5 parity across Decision Desk and Guide.
- `cockpit/live-ui`: Extend typed `tool.call.toolview` contract to register `bizsim_methods` (`10 -> 11` toolview slots) and render `bizsim_calc`/`bizsim_methods` as bilingual program-verified KPI receipt cards wired to `openCockpitTab` and `openDocument`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/decision/{chart-kit.tsx,funnel-cohort-lab.tsx,inventory-wc-lab.tsx,pricing-mix-lab.tsx,studio-labs.tsx,cashflow-lab.tsx,dossier-sections.tsx,decision-studio.tsx}`, `packages/bizsim-pack/src/client/intake/guide.tsx`, `packages/bizsim-pack/src/client/expert/tool-views.tsx`, `packages/bizsim-pack/src/client/registration.tsx`, `packages/bizsim-pack/src/client/contract/{dictionaries-zh-methods.ts,dictionaries-en-methods.ts,dictionaries-zh.ts,dictionaries-en.ts,studio.css,types.ts}`, `packages/bizsim-pack/src/client/README.md`, `tests/contracts/{cockpit-studio,cockpit-expert-onboarding,cockpit-client,dsh-plugin-lifecycle,dsh-whole-client-assembly,dsh-whole-client-decision}.*`.
- Compatibility: Preserves `STUDIO_LABS` / `resolveStudioLab` / `hasStudioLabData` compatibility exports alongside keyed `bizsim.studio.lab` slots; existing `what-if` and `multi-period-cashflow` lab behaviors remain intact.
- Acceptance: 3-way 5:5 parity passes, 11 `tool.call.toolview` entries mount & dispose cleanly, bilingual parity & `pnpm dup` & `pnpm verify --strict-warnings` & `pnpm test:client:whole` & `pnpm test` pass green, and live isolated dev GUI `probe:ui-sweep` passes visual inspection.

## Decomposition

- source_issue: `2026-12-29-04-ux-v10-five-labs-and-calc-receipts`
- change_count: 1
- this_change: ux-v10-five-labs-and-calc-receipts
- carried_issues: none
- why_this_many: Owns `cockpit/decision-ui` + `cockpit/live-ui` (2 capabilities, 2 `MODIFIED` requirements) to land shared chart primitives, all 5 interactive labs on keyed `bizsim.studio.lab`, and program-verified toolview receipt cards in one cohesive capstone change.
- not_split_because: All 5 labs share `chart-kit.tsx` and `bizsim.studio.lab` slot registration; landing them together prevents duplication, guarantees immediate 5:5 parity, and completes UX v10 in one visual sweep.
- landing_order: 4/4 final capstone in the 4-issue simulation-engine roadmap (follows archived `2026-12-29-03-ux-v10-projection-and-showcase`; closes research thread `2026-12-29-simulation-engine-architecture`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: How do we compose all 5 deterministic simulation sandboxes on shared zero-dependency `--dsw-*` primitives via keyed DSH `bizsim.studio.lab` slots and surface program-verified KPI receipt cards in `tool.call.toolview` without violating `R-003`, `R-037`, `R-042`, or `pnpm dup`?
- adjacent contracts: `cockpit/workspace-ui` (`SlotFactory` `'bizsim.studio.lab.host'` and `GuidePage` showcase landed in Change 3/4), `cockpit/projection` (5-engine `StudioData` payloads & 5 specimens).
- evidence seam: Real React interaction tests (`cockpit-studio.spec.ts`, `cockpit-expert-onboarding.spec.ts`), real DSH `SlotRegistry` (`dsh-plugin-lifecycle.spec.ts`), 66-plugin whole-client assembly (`pnpm test:client:whole`), and live isolated dev GUI visual sweep (`probe:ui-sweep`).
- not in scope: Edits to `vendor/dsh/`, third-party chart packages, case-file writes from Cockpit, or committed `.png` files.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/decision-ui` + `openspec/specs/cockpit/live-ui`
- discovery entry: Decision Desk (`DecisionView`), Guide showcase (`GuidePage`), chat stream (`tool.call.toolview`)
- earliest capture layer: `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `pnpm test:client:whole`, `pnpm probe:ui-sweep`
