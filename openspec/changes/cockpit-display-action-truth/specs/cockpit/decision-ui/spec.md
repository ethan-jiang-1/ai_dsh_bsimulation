# Spec Delta

## MODIFIED Requirements

### Requirement: Decision view and brief surface present evidence, countercase, and HITL cues

The client SHALL register one session-local Decision view preferring `run.question`
in its topbar, with friendly What-If KPI labels, localized audit counts, executive
brief, countercase, gaps, and next step. Active `not_ready` runs SHALL render live
progress, and their draft CTA SHALL render only while no HITL ask is pending; a
pending HITL ask SHALL take its place with a read-only return-to-chat cue.
`Process` SHALL omit duplicated `gaps` and `trigger` sections while localizing
subagent roles.

#### Scenario: Brief surface preserves currency signs, explains human gaps, and highlights pending H1/H2

- **WHEN** the Decision view or right-sidebar Brief renders a ready brief with currency `$` amounts, an unreadable brief, an active in-progress `not_ready` brief, or a pending H1/H2 ask
- **THEN** currency `$` signs stay intact, unreadable briefs are named explicitly, active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, a draft CTA only while no HITL ask is pending, and folded technical details, and pending H1/H2 asks highlight decision sections

#### Scenario: Commercial Decision Desk, deduplicated Process, and read-only HITL return cue

- **WHEN** Decision Desk, right-sidebar `Brief`, and `Process` render a ready case with pending active HITL, What-If metrics, and subagent chats
- **THEN** Decision Desk headlines `run.question` and shows friendly KPI labels with `metric_id (formula_ref)` tooltips, `Brief` displays a strictly read-only return-to-chat guidance cue, and `Process` omits duplicated `gaps` and `trigger` while localizing subagent role names

#### Scenario: Blocked, legacy, and waiting states are told as they are

- **WHEN** the projection reports `ask.hitl.type = blocked`, `legacy = true`, or a
  `not_ready` run whose only next step is a pending human answer
- **THEN** the Brief names the block reason and drops the decision options, the
  legacy case carries a read-only notice and drops the decision options, and the
  waiting run says it waits for the answer instead of claiming progress

#### Scenario: One next step while a HITL answer is pending

- **WHEN** an active `not_ready` run in the right-sidebar `Brief` has a pending HITL ask and a writable composer
- **THEN** the card renders the HITL answer path (options or the read-only return cue) and does not render the draft CTA, so the case offers exactly one next step

#### Scenario: Pathless gate and studio validation errors stay readable

- **WHEN** a Brief receives a gate error without a file path or a studio validation error
- **THEN** it shows a localized summary without empty parentheses, and raw parser text is available only in expandable technical details

#### Scenario: Same-version compatibility, read-only review, and blocked disposition name the available route

- **WHEN** a case reports compatible drift with the same version, a read-only recoverable compatibility state, or a blocked human-disposition state
- **THEN** the Brief says the versions are the same but the behavior fingerprint needs confirmation, explains that accepting requires an editable continuation when available, and names the CLI block_disposition path rather than presenting an action that does not exist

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

#### Scenario: Causal sensitivity rows use the KPI unit

- **WHEN** a causal What-If specimen or Studio lab renders sensitivity swings
- **THEN** each swing is formatted with the summary KPI unit and no ratio lever produces a percentage derived from a cash difference
