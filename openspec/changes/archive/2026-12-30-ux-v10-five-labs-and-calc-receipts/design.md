# Design: UX v10 Five Interactive Labs & Calc Receipt Cards

## Context

Issues 01–03 landed the 5-engine deterministic kernel (`what-if`, `multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`), Lead engine discovery & pocket elicitation, generalized 5-engine host projections, 5 validated 14-gate SMB specimens, and the unique root DSH `SlotFactory` `'bizsim.studio.lab.host'` declaring keyed `'bizsim.studio.lab'`. This final capstone (Change 4/4) replaces the closed 2-engine interactive lab map and the temporary `SpecimenMethodKpiCard` text-table fallback with five shared zero-dependency interactive SVG labs mounted on keyed `bizsim.studio.lab` slots, and upgrades `bizsim_calc` & `bizsim_methods` in `tool.call.toolview` into program-verified KPI receipt cards.

- Checked rejected: `R-001` (vendor strictly read-only), `R-003` (zero runtime npm dependencies — no Recharts/Chart.js), `R-037` (cockpit strictly read-only; sliders compute in memory only), `R-038` (native composer untouched), `R-042` (pure `--dsw-*` tokens, zero `#hex`, no fake DOM clicks, 100% bilingual key symmetry), `R-046` (live Chrome probes stay in `probes/e2e/`, outside `pnpm test`).

## Goals / Non-Goals

**Goals**
- Extract zero-dependency pure `--dsw-*` visualization and sandbox shell primitives (`packages/bizsim-pack/src/client/decision/chart-kit.tsx`) preventing `pnpm dup` clones across 5 interactive labs.
- Mount all 5 read-only interactive labs (`WhatIfLab`, `CashflowLab`, `FunnelCohortLab`, `InventoryWorkingCapitalLab`, `PricingChannelMixLab`) on keyed `bizsim.studio.lab` slots with 3-way 5:5 parity (`SharedMethodRegistry === NodeMethodRegistry === bizsim.studio.lab`), dual slider+numeric inputs, one-click stress provocation, and `conditional_refs` chips across both Decision Desk and Guide.
- Register `bizsim_methods` on `tool.call.toolview` (`10 -> 11` entries) and render `bizsim_calc` & `bizsim_methods` as bilingual program-verified red/green KPI receipt cards wired to real `openCockpitTab(ctx.sidebarRight, 'brief')` and `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`.

**Non-Goals**
- Modifying `vendor/dsh/` or adding runtime npm charting dependencies.
- Persisting slider states or mutating case files from Cockpit UI.
- Committing `.png` screenshots into git.

## Decisions

1. **Zero-dependency shared chart & shell kit (`packages/bizsim-pack/src/client/decision/chart-kit.tsx`)**:
   - Every visual uses inline SVG + `var(--dsw-*)` / `currentColor` tokens (strictly zero `#hex`).
   - Four reusable primitives eliminate duplication (`0 clones` in `pnpm dup`): `StudioLabShell` + `renderStudioLabHeader` + `DualControlSlider`, `SvgCartesianFrame` (with shared `yAxis` + keyboard navigation), `SvgWaterfallChart` (reused by `FunnelCohortLab` & `PricingChannelMixLab`), and `SvgStackedAreaBand` (reused by `InventoryWorkingCapitalLab`).
2. **All 5 labs registered on keyed `bizsim.studio.lab` slot (zero closed 2-engine dispatch)**:
   - `studio-labs.tsx` exports all 5 labs in `STUDIO_LABS` (preserving compatibility exports while covering all 5 registered methods).
   - `registration.tsx` registers all 5 labs onto keyed `'bizsim.studio.lab'` (`ctx.slots.inject('bizsim.studio.lab', ...)`), and both `DossierConclusionSection` (`dossier-sections.tsx`) and `GuidePage` (`guide.tsx`) dispatch via `renderFactorySlot('bizsim.studio.lab.host', { method, labProps, fallback })` with direct fallback outside DSH `SlotRenderer`.
   - `GuidePage` retires its temporary `SpecimenMethodKpiCard` text-table fallback now that all 5 interactive labs mount directly inside the specimen dossier.
3. **Program-verified receipt cards (`packages/bizsim-pack/src/client/expert/tool-views.tsx`)**:
   - Add `'bizsim_methods'` to `BIZSIM_TYPED_TOOL_NAMES` (`6 -> 7`, total `tool.call.toolview` registrations `10 -> 11`).
   - On `phase === 'result' && !isError && !parsed.parseError`, `bizsim_calc` renders a "Program-verified" badge, top 2 red/green KPI pills parsed fault-safely from `outputs` / `scenarios` / `strategies[].summary`, and real Brief/Scenarios CTAs (`openCockpitTab` & `openDocument`). `bizsim_methods` renders a verified catalog/describe receipt.
4. **Bilingual dictionary organization**:
   - Place new lab and receipt keys in `dictionaries-zh-methods.ts` & `dictionaries-en-methods.ts` spread into `ZH` & `EN` (with `cockpit-client.spec.ts` CJK whitelist and `src/client/README.md` updated).

## Alternatives

- **Third-party SVG charting library (Recharts / Chart.js)**: Rejected (`R-003` zero runtime npm dependencies, bundle bloat, `#hex` theme drift).
- **Per-lab bespoke shell/slider JSX without `chart-kit.tsx`**: Rejected (triggered 10 `jscpd` clones in initial build; extracting `chart-kit.tsx` brought clones to 0 and removed >160 lines of duplicated JSX).
- **Opening Decision Desk from `tool.call.toolview` via nonexistent `openView` or fake DOM clicks**: Rejected (`R-042`; `ToolCallCommonProps` exposes neither `openView` nor DOM tab hooks; real `openCockpitTab(ctx.sidebarRight, 'brief')` + `openDocument` are public and reliable).

- Promote to openspec/rejected/: no (all rejected routes are already enforced by existing R-003 and R-042)

## Risks / Trade-offs

- **Studio payload completeness**: Browser-side interactive recomputation for methods #3–#5 depends on `rawInput` projected by `src/lib/methods/{funnel-cohort,inventory-working-capital,pricing-channel-mix}.ts`; each lab degrades safely to displaying precomputed `strategies` if `rawInput` is absent.
- **Visual layout density across light/dark themes and narrow containers**: Mitigated by `@container (max-width: 780px)` stacking in `studio.css`, pure `--dsw-*` tokens, and live isolated dev GUI verification via `pnpm probe:ui-sweep`.

## UI/UX Contract

| Surface | User goal | Visual & interactive invariants |
|---|---|---|
| `WhatIfLab` & `CashflowLab` | Stress-test steady-state breakeven or 3–60 period cash troughs in memory | Dual slider + numeric input, one-click stress provocation CTA, reset, draft follow-up, `--dsw-*` tokens, zero disk writes |
| `FunnelCohortLab` | See why high-ROAS ads lose cash after returns and when cohorts pay back | `SvgWaterfallChart` (gross GMV -> net profit), unit-cohort cumulative contribution vs true net CAC payback cross, retention strip, `reverse_breakeven` badge, one-click stress ("Return rate +10pp"), dual inputs |
| `InventoryWorkingCapitalLab` | See how MOQ, prepay, lead time, and AR tie up cash and risk slow-moving stock | `SvgStackedAreaBand` (inventory + prepay + AR vs NWC redline), stockout & slow-moving alert bar, one-click stress ("Demand -30% & +1 period delay"), dual inputs |
| `PricingChannelMixLab` | See whether promo discounts + commissions + cannibalization still make money | `SvgWaterfallChart` (pocket price waterfall), SKU x Channel margin table flagging negative-margin cells, closed-form breakeven lift gauge (honest `unachievable_negative_margin`), one-click stress ("Cannibalization x1.5 & +5pp discount"), dual inputs |
| `BizSimToolCard` (`bizsim_calc` & `bizsim_methods`) | Trust deterministic arithmetic directly in the chat stream and jump to evidence | "Program-verified" badge, red/green KPI receipt pills, real CTAs (`openCockpitTab` + `openDocument`), fault-safe JSON parsing on malformed/error payloads |

## Guard Decision Table

| Guard / Surface | Absent / Empty | Invalid / Malformed | Valid Legacy (`what-if` / `cashflow`) | Valid New (`funnel` / `inventory` / `pricing`) | Cross-Context / Session | Recovery / Reset |
|---|---|---|---|---|---|---|
| `bizsim.studio.lab` keyed dispatch & `StudioLabHost` | Missing/empty model returns `null` (no blank box) | Unknown method ID returns `null` (fail closed) | `what-if` and `multi-period-cashflow` dispatch via keyed `bizsim.studio.lab` | All 3 new engines dispatch via keyed `bizsim.studio.lab` with 5:5 parity across Shared/Node/UI | Works in both `DecisionView` (`session`) and `GuidePage` (`root`, zero `SessionProvider`) | Reset button restores exact baseline levers & recomputes `<16ms` |
| `DualControlSlider` & Stress Button (`chart-kit.tsx`) | No levers -> renders nothing | Non-finite / out-of-range numeric input clamped to `[min, max]` | Synchronizes slider & number box on `WhatIfLab` / `CashflowLab` | Synchronizes slider & number box on all 3 new labs; one-click stress shifts levers in memory only | Strictly read-only (`R-037`): zero `fetch`/disk writes | Reset restores baseline state cleanly |
| `BizSimToolCard` (`bizsim_calc` & `bizsim_methods`) | `preparing` / `start` renders preparing shimmer | Malformed JSON shows `tool.typed.parseError`; `isError` shows error verbatim | Existing `bizsim_calc` `outputs` & `formula_result` payloads render KPI receipt pills | New `strategies[]` summary payloads & `bizsim_methods` list/describe payloads render KPI/catalog receipts | CTAs call `openCockpitTab(sidebarRight, 'brief')` & `openDocument(..., 'scenarios/SCENARIOS.md')` only when handlers/runPath exist | Next tool result replaces state cleanly; HMR dispose unregisters all 11 toolviews |
