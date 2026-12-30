## MODIFIED Requirements

### Requirement: Decision Studio renders evidence visuals, provenance hover, and read-only What-If

Decision Studio SHALL render provenance hover cards, an honest `SensitivityTornado`, an upgraded `PanelSpectrumMatrix`, full-width `WhatIfLab` (legacy v1 sliders/presets plus `bizsim-causal-what-if/2` zero-jargon verdict card, `?` guide strip, vital levers, live sensitivity/goal-seek redlines, `--dsw-*` SVG risk band, and plain-language formula ledger), `IterationDiffCard`, and responsive 390px SVG/table framing without mutating disk or adding a second `.module.css`.

#### Scenario: Decision Studio renders visuals, provenance hover, and draft-only What-If

- **WHEN** Decision Studio mounts for a case with Studio projection data (including optional declared `model.drivers` and unit-payback formulas)
- **THEN** SVG tornado, panel matrix, provenance hover cards, and draft-only What-If controls render without mutating any case file, respect validated driver bounds, flag unachievable payback in localized copy when net contribution is non-positive, and judge payback target attainment from unrounded values

#### Scenario: WhatIfLab renders preset pills and IterationDiffCard compares consecutive rounds

- **WHEN** `WhatIfLab` mounts with `model.scenarios[]` or Decision Studio renders at `iteration >= 1` with `iterationDiff.available`
- **THEN** clicking a scenario pill moves sliders and tags non-slider overrides read-only, `IterationDiffCard` shows basis/metric/panel/decision changes cleanly in both `zh` and `en` (preserving localized unavailable basis copy), and `cafe-payback` keeps 3 core sliders intact

#### Scenario: Cross-unit or single-row sensitivity degrades to threshold cards and panel matrix hides specimen links

- **WHEN** `SensitivityTornado` receives cross-unit or single-row rows across `EFFECT_KINDS` (including `ending_cash`), or `PanelSpectrumMatrix` renders a specimen versus a live case with `subagent_session_id`
- **THEN** `SensitivityTornado` renders threshold cards with color+text cues (never a fake 100% green bar), and `PanelSpectrumMatrix` shows canonical bilingual seats, strengths/risks/kill/`basis_refs`, and live session links strictly outside offline specimens

#### Scenario: Unavailable subagents stay hidden, seat keys normalize, and AR slider scopes to active strategy

- **WHEN** `studio.ts` matches an unavailable subagent, `PanelSpectrumMatrix` renders `customer-ceo` or `other` verdict bucket, or `CashflowLab` adjusts `arDaysDelta` on a selected strategy
- **THEN** dead subagent links are omitted, normalized bilingual seat labels and `other` counts render cleanly, and non-selected strategies remain unchanged

#### Scenario: WhatIfLab renders unified causal v2 view full-width with zero jargon and responsive framing

- **WHEN** `DecisionView` or `WhatIfLab` mounts a `bizsim-causal-what-if/2` specimen (`bp-chain-expansion`, `bp-ai-saas-launch`, or `bp-hardtech-mfg`) in `zh` or `en`
- **THEN** the lab renders full-width inside `.dossierBandGrid` (no `.bsim-studio-grid-2` squeeze) with three-tone verdict, collapsible `?` guide strip, scenario pills, sliders/stress/reset, sensitivity and breakeven redlines, `--dsw-*` SVG risk band (`height: auto`, `overflow: hidden`), wrapped formula ledger with red-team notes, zero `#hex`, and zero jargon

### Requirement: Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS

Keyed `bizsim.studio.lab` slots (and `STUDIO_LABS`) SHALL register read-only labs in dynamic N:N parity with `SharedMethodRegistry`/`NodeMethodRegistry`, built on zero-dep `--dsw-*` `chart-kit.tsx` primitives with dual slider+number inputs, stress provocation, `conditional_refs`, and open `renderFactorySlot('bizsim.studio.lab.host', ...)` dispatch (no closed `STUDIO_LABS` pre-block) reused across Decision Desk and Guide.

#### Scenario: Multi-period Studio view renders accessible bilingual cashflow visuals and draft-only controls

- **WHEN** Decision Desk or Guide renders any registered method in `zh` or `en` and the user adjusts sliders, numeric inputs, or one-click stress provocation, or clicks Reset or Ask
- **THEN** the keyed `bizsim.studio.lab` entry renders pure `--dsw-*` SVG charts (`SvgWaterfallChart`, `SvgStackedAreaBand`, or cashflow trajectories), recomputes deterministically via shared engines with zero disk writes, and preserves `what-if` and `multi-period-cashflow` behavior

#### Scenario: CashflowLab renders risk badges, interactive readouts, honest payback_kind, and conditional AR slider

- **WHEN** `CashflowLab` renders a `positive_from_start` or buffer-breaching strategy, or `FunnelCohortLab`, `InventoryWorkingCapitalLab`, or `PricingChannelMixLab` renders return drag, NWC redlines, negative-margin cells, or `reverse_breakeven`
- **THEN** each lab displays matching risk/status badges, `basis_refs`/`conditional_refs` provenance chips, honest `payback_kind`/`breakeven_status` wording, and dynamic N:N parity across `STUDIO_LABS`, `SharedMethodRegistry`, and `NodeMethodRegistry`

#### Scenario: Multi-period Studio view renders registered labs in dynamic N:N parity via open factory slot

- **WHEN** Decision Desk or Guide renders any registered method, or a host supplies a factory entry outside `STUDIO_LABS`
- **THEN** `STUDIO_LABS`, `SharedMethodRegistry`, and `NodeMethodRegistry` stay in dynamic N:N parity, `dossier-sections.tsx` delegates through `STUDIO_LAB_HOST_FACTORY` without a closed pre-block, recomputation stays deterministic in memory, and `style[data-plugin]` count stays `2`
