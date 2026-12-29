# Proposal: ux-v10-engine-projection-and-showcase

## Why

Mainline Cockpit remains on UX v9: `SettingsTab` hides BizSim's five simulation engines behind three abstract posture controls, `GuidePage` presents a static three-column text block for a single café example with an outdated "no multi-period cashflow" disclaimer, and both `packages/bizsim-pack/src/cockpit/specimen.ts` (`derived.length === 0`) and `packages/bizsim-pack/src/client/contract/specimen-store.ts` (`extractWhatIfDrivers`) reject non-`what-if` specimens while `studio.ts` only forwards `extra?.cashflow` and drops non-cashflow `conditional_refs`. With all five simulation engines and their deterministic gates landed in Changes 1–2, this change delivers the UX v10 projection surface, all five 14-gate SMB specimens, workspace engine settings persistence, unique root DSH `SlotFactory` (`bizsim.studio.lab.host`), and the upgraded Guide/Settings shell.

## 可观察断言

- 入口: `GET /bizsim/methods`, `GET /bizsim/specimens`, `GET/POST /bizsim/run-settings`, `bsim init`, and BizSim Web Cockpit (`GuidePage` 5-engine showcase, `SettingsTab`, `conversation.input.left`, DSH `settings.section`).
- 看到: `/bizsim/methods` and `/bizsim/specimens` return all 5 registered engines and 5 validated 14-gate specimens read-only; `_run-settings.json` (`v: 1`) persists `simulation_method` (`auto` or 5 registered IDs) and drives `bsim init` + `createCase`; `studio.ts` projects all 5 method payloads and `conditional_refs`; `GuidePage` renders the 5-engine UX v10 showcase via root `SlotFactory` `'bizsim.studio.lab.host'` (or honest read-only KPI fallback) with zero `SlotAssemblyError` without `SessionProvider`; `SettingsTab`, `conversation.input.left`, and root `settings.section` present bilingual engine selection.
- 反例: Any non-`what-if` specimen `detail=studio` returns HTTP 400; `_run-settings.json` accepts `"custom"` for `simulation_method` or mutates `SETTINGS_FIELDS`/`POSTURE_FIELDS`; any bundled specimen fails `SPECIMEN_GATES` or leaks backticked repo paths; `GuidePage` throws `SlotAssemblyError` or crashes with duplicate slot declaration; L0 imports L1 (`verify-client-domain-graph` red); bilingual dictionary keys drift.

## What Changes

- Add read-only `GET /bizsim/methods` and `GET /bizsim/specimens` routes (`auth: 'anonymous'`, `405` on non-GET) and shared isomorphic `hasStudioModelData(studio)` exposed via Layer-0 `src/client/contract/` to replace `derived.length === 0` (`specimen.ts`) and `extractWhatIfDrivers` (`specimen-store.ts`).
- Generalize `packages/bizsim-pack/src/cockpit/studio.ts` and wire contracts (`src/shared/contracts.ts`, `src/client/contract/wire.ts`) to forward all 5 method studio payloads (`cashflow`, `funnelCohort`, `inventoryWorkingCapital`, `pricingChannelMix`) and collect/enrich `conditional_refs` across all engines.
- Add four new 14-gate `v14` bundled specimens (`chain-expansion-cashflow`, `douyin-apparel-funnel`, `seasonal-goods-inventory`, `meituan-promo-mix`) alongside `cafe-payback`, link their `specimen_id` in `ENGINE.md`, and regenerate `manifests.generated.ts`.
- Extend `_run-settings.json` (`v: 1`) with `simulation_method` (`'auto'` + 5 registered IDs, rejecting `'custom'`, separate from `SETTINGS_FIELDS`/`POSTURE_FIELDS`) and wire it into `scripts/bsim/commands/lifecycle.ts` (`bsim init`) and `packages/bizsim-pack/src/cockpit/new-case.ts`.
- Register unique root `SlotFactory` `'bizsim.studio.lab.host'` (`children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`) and root `settings.section` (`id: 'bizsim-engines'`) in `registration.tsx`; upgrade `GuidePage` to the UX v10 5-engine showcase (retiring the outdated "no multi-period cashflow" copy) and `SettingsTab` / `SettingsEntry` with bilingual engine selection.
- 明确不做：No edits to `vendor/dsh/` (`R-001`); no third-party npm chart packages (`R-003`); no new interactive React Labs #3/#4/#5 or `tool.call.toolview` receipt cards (owned by Issue 04 / Change 4/4); no case file writes from Cockpit (`R-037`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: Read-only `/bizsim/methods` and `/bizsim/specimens` routes + 5 validated 14-gate specimens + `hasStudioModelData(studio)`; `_run-settings.json` v1 `simulation_method` wired into `bsim init` & `createCase`; generalized multi-engine `StudioDetail.model` + `conditional_refs`.
- `cockpit/workspace-ui`: Unique root `SlotFactory` `'bizsim.studio.lab.host'`, UX v10 5-engine `GuidePage` showcase retiring outdated single-engine disclaimer, and bilingual engine selector in `SettingsTab`, `conversation.input.left`, and root `settings.section`.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/{contracts.ts,methods/registry.ts}`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/src/cockpit/{routes.ts,specimen.ts,studio.ts,new-case.ts}`, `packages/bizsim-pack/src/methods-specs/*/ENGINE.md`, `packages/bizsim-pack/specimens/*`, `packages/bizsim-pack/src/client/{registration.tsx,intake/guide.tsx,settings/settings.tsx,contract/*}`, `tests/lib/cockpit/specimen.spec.ts`, `tests/lib/run/run-settings.spec.ts`, `tests/contracts/{cockpit-studio,cockpit-client,cockpit-settings-client,dsh-client-contracts,dsh-plugin-lifecycle,dsh-loader-composition}.spec.ts`.
- Compatibility: `_run-settings.json` stays `v: 1` (missing `simulation_method` normalizes to `'auto'`); existing `cafe-payback` specimen and `what-if` studio behavior remain backward-compatible; `GET /bizsim/methods` and `GET /bizsim/specimens` are additive anonymous read-only routes.
- Acceptance: All 5 bundled specimens pass 14 `SPECIMEN_GATES` with zero backticked repo paths; `pnpm test:client:whole`, `pnpm test:bilingual`, `pnpm verify --strict-warnings`, and `pnpm test` pass green.

## Decomposition

- source_issue: `2026-12-29-03-ux-v10-projection-and-showcase`
- change_count: 1
- this_change: ux-v10-engine-projection-and-showcase
- carried_issues: none
- why_this_many: Owns `cockpit/projection` + `cockpit/workspace-ui` (2 capabilities, 4 `MODIFIED` requirements) to land 5-engine projections, 5 specimens, workspace engine settings, `SlotFactory`, and UX v10 Guide/Settings shell in one cohesive change.
- not_split_because: Host projection routes, bundled specimens, and the Guide/Settings surfaces consuming them are tightly coupled; one change prevents orphaned routes and duplicate closeout cycles.
- landing_order: 3/4 in the 4-issue simulation-engine roadmap (follows `2026-12-29-02-lead-discovery-and-pocket-elicitation`; unblocks `2026-12-29-04-ux-v10-five-labs-and-calc-receipts`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/` + `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: How do we project all 5 simulation engines and 5 validated specimens read-only, persist workspace engine selection cleanly in `_run-settings.json` v1, and expose UX v10 Guide/Settings + DSH `SlotFactory` without violating L0/L1 graph rules or DSH slot contracts?
- adjacent contracts: `artifacts/scenarios` (5 registered methods & `manifests.generated.ts`), `cockpit/decision-ui` (consumes `bizsim.studio.lab` in Change 4/4).
- evidence seam: In-memory `registerCockpitRoutes` + `SPECIMEN_GATES` + real DSH `SlotRegistry` (`dsh-plugin-lifecycle.spec.ts`) + whole-client DSH assembly (`pnpm test:client:whole`) + bilingual & CSS guards.
- not in scope: Interactive React Labs #3/#4/#5, `chart-kit.tsx`, and `tool.call.toolview` receipt cards (Change 4/4); edits to `vendor/dsh/`.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/projection` + `openspec/specs/cockpit/workspace-ui`
- discovery entry: `GET /bizsim/methods`, `GET /bizsim/specimens`, `SettingsTab`, `GuidePage`
- earliest capture layer: `tests/lib/cockpit/specimen.spec.ts`, `tests/lib/run/run-settings.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `pnpm test:client:whole`
