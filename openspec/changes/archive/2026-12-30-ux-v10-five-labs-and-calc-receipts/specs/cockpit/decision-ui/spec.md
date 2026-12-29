## MODIFIED Requirements

### Requirement: Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS

Keyed `bizsim.studio.lab` slots (and `STUDIO_LABS`) SHALL register all 5 read-only labs (`what-if`, `multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`) in 5:5 parity with `SharedMethodRegistry`/`NodeMethodRegistry`, built on zero-dep `--dsw-*` `chart-kit.tsx` primitives with dual slider+number inputs, stress provocation, `conditional_refs`, and shared `renderFactorySlot('bizsim.studio.lab.host', ...)` reuse across Decision Desk and Guide.

#### Scenario: Multi-period Studio view renders accessible bilingual cashflow visuals and draft-only controls

- **WHEN** Decision Desk or Guide renders any of the 5 registered methods in `zh` or `en` and the user adjusts sliders, numeric inputs, or one-click stress provocation, or clicks Reset or Ask
- **THEN** the keyed `bizsim.studio.lab` entry renders pure `--dsw-*` SVG charts (`SvgWaterfallChart`, `SvgStackedAreaBand`, or cashflow trajectories), recomputes deterministically via shared engines with zero disk writes, and preserves `what-if` and `multi-period-cashflow` behavior

#### Scenario: CashflowLab renders risk badges, interactive readouts, honest payback_kind, and conditional AR slider

- **WHEN** `CashflowLab` renders a `positive_from_start` or buffer-breaching strategy, or `FunnelCohortLab`, `InventoryWorkingCapitalLab`, or `PricingChannelMixLab` renders return drag, NWC redlines, negative-margin cells, or `reverse_breakeven`
- **THEN** each lab displays matching risk/status badges, `basis_refs`/`conditional_refs` provenance chips, honest `payback_kind`/`breakeven_status` wording, and 3-way 5:5 parity with `SharedMethodRegistry` and `NodeMethodRegistry`
