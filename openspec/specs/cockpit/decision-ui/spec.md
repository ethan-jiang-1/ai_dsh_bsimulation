# cockpit/decision-ui Specification

## Purpose

Define BizSim decision reading, interactive simulation sandboxes, and executive deliverable actions: unified `Decision Brief` right-sidebar tab (`Brief` / `Process` primary views and explicit secondary `Run settings`), Decision view and six-section Decision Desk dossier (`canShowRecommendation`, `composerSeat`), evidence/deliverable link refusals, token-native evidence visuals and draft-only `WhatIfLab`, and multi-period `CashflowLab` via `STUDIO_LABS`. Strictly read-only toward case artifacts; excludes workspace shell/Cases (`cockpit/workspace-ui`), live views (`cockpit/live-ui`), and HTTP projections (`cockpit/projection`).

## Requirements

### Requirement: Unified right-sidebar tab is read-only, discoverable, and session-local

The client SHALL mount one read-only session-local right-sidebar tab (`Brief | Process` primary tabs; `settings` reachable as secondary view via back-to-brief bar and an accessible `CockpitHub` header icon button), register its additive guide card at `order: 5`, tolerate `null` settings/readiness, keep composer `SettingsEntry` hidden on blank and case-bound sessions, and consume one-shot auto-open after surface adoption.

#### Scenario: Unified tab stays read-only, tolerates null payloads, and waits for surface adoption

- **WHEN** the right-sidebar tab opens with `null` settings/readiness, receives a pending HITL ask, or auto-opens from Cases
- **THEN** it renders read-only with strictly 2 primary segmented tabs (`brief | process`), maps legacy `decision` navigation back to `brief`, exposes a secondary settings icon button in `CockpitHub` header that switches into `settings` with a back-to-brief bar, names the next HITL ask, registers the additive guide at `order: 5`, hides `SettingsEntry` when a session is bound to an active case, and consumes its one-shot auto-open token only after surface adoption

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

### Requirement: Decision Desk renders full-lifecycle six-section dossier and coordinates with DSH composerSeat

`DecisionView` SHALL render one six-section dossier with localized blockers (no raw English leakage or redundant CLI lines when GUI accept exists), purified executive copy, polished offline specimen visuals/status, formatted sensitivity/What-If units without duplicate chips, deduplicated `Cases` preview header, composer clearance, compact `CaseDocActions` with `?format=clean` reading link alongside `FinalLink`, and fault-safe `composerSeat` actions.

#### Scenario: Middle-state continuity keeps existing evidence and interactive labs visible under recommendation lock

- **WHEN** `DecisionView` renders an active `not_ready` case carrying completed Basis counts, `studio.sources` with `readiness`, scenarios, panel verdicts, `research/plan.json`, `ValidationConditions`, or `STUDIO_LABS` data
- **THEN** the recommendation headline remains locked behind `canShowRecommendation`, deterministic `blockers`/`pack_compat` appear honestly in the `now` band, and already-completed evidence, interactive calculator labs, conditions, and ledger rows remain inspectable

#### Scenario: Ready Decision Desk restores critical conditions, crux falsifiers, gap impacts, candidates, and 4-tier intent receipts

- **WHEN** `DecisionView` renders a case with `ValidationConditions` (`critical` + `open`), `crux.status`/`crux.falsifier`, `gaps.impact`, `candidates` + PEV-C verdicts, settled `decisions`, `lineage.rerunCount`, and `feedback_notes`
- **THEN** the `against` section shows `crux.status`, `crux.falsifier`, `gaps.impact`, and candidate review summaries, and the `decision` section flags `critical` + `open` conditions blocking `adopt` alongside the decision confirmation ledger receipt, `rerun` lineage hint, and collapsible non-authoritative feedback notes

#### Scenario: In-place composerSeat coordination reveals pending question panels and respects action freezes

- **WHEN** a live session has an active `userQuestions` `callId` or a writable draft fix action under healthy vs `sync_stale`/`disconnected` state
- **THEN** clicking the reveal trigger invokes optional `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` without switching away from `DecisionView`, draft CTAs fill `inputActions.setDraft(...)` with inline confirmation, and action controls disable when `!situation.canAct`

#### Scenario: Trust proof strip stays neutral on offline specimen and decision section speaks plain language

- **WHEN** Decision Desk renders `cafe-payback` (`readonly`, unlinked) versus a live case with recorded decisions, `instrument.not_done`, and open critical conditions
- **THEN** proofs 3 and 4 stay calm `neutral` on `cafe-payback`, `EvidenceCoverageBar` expands three `B-*` groups in-page, the decision timeline hides raw English enums (muting `DEC-*`/`call_id`), and `not_done`/`criticalOpenBlocksAdopt` sit directly beside `adopt`

#### Scenario: Terminal cases hide drift noise, distinguish superseded, and localize error attribution and clean export

- **WHEN** the UI renders a `closed`/`superseded` case with `compatible_drift`, an optional artifact read failure, a non-filename gate error, or strips digest bullets in clean export
- **THEN** drift banners stay hidden on terminal runs, `superseded` renders distinct status/dot, `unreadableRowHint` avoids blaming `state.json`, `gateFileNames` omits raw prose sentences, and clean export leaves no orphaned `-` bullets

#### Scenario: Executive copy, offline specimen polish, studio formatting, and clean FINAL access

- **WHEN** Decision Desk, `Cases` preview, `ProcessTab`, `CaseDocActions`, or future-schema guard renders
- **THEN** `BlockerAlertList` localizes by `kind`/`code` (deduplicating `pack_compat`), `CompatBreakerBanners` hides the raw CLI line when the GUI accept button renders, offline specimens hide empty `0->1` `IterationDiffCard`, hide `暂无活跃问题卡`, show `studio.panelSpecimenNote` once, and show specimen publish status; `SensitivityTornado` strips duplicate `(B-XX)` refs and redundant periods while formatting thousands separators; `Cases` preview omits duplicate `决策台` topbar; `ProcessTab` counts `human`, uses `canonicalSeatLabel`, and strips `iter-`; `CaseDocActions` collapses below `460px` and provides a `?format=clean` reading link alongside `DossierDeliverySection` without breaking `FinalLink`

### Requirement: Evidence and deliverable links surface a refusal and the brief names the error class

The Brief and Decision Studio footer SHALL render a visible refusal (`doc.openFailed`)
at the click site when the document viewer returns `false` or throws, SHALL NOT drop
that refusal silently, and SHALL NOT send the reader to the raw `/bizsim/final?...`
route when a viewer handler exists. The degraded banner SHALL say "部分文件读取失败"
only when `readErrors` is non-empty; a gate-only projection SHALL instead name the
offending artifacts in `brief.gateErrors`.

#### Scenario: A refused evidence click stays visible

- **WHEN** a footer document button's viewer returns `false` or throws
- **THEN** the footer shows the localized refusal under the row

#### Scenario: The banner never mislabels a gate error

- **WHEN** the projection carries only content-gate errors
- **THEN** the brief shows the gate line naming the file and does not claim a read failure

#### Scenario: A healthy click is unchanged

- **WHEN** every artifact is readable and the viewer opens
- **THEN** the five entries open their documents in the right sidebar as before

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
