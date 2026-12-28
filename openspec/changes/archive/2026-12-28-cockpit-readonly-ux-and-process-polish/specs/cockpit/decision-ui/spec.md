## MODIFIED Requirements

### Requirement: Decision Desk renders full-lifecycle six-section dossier and coordinates with DSH composerSeat

`DecisionView` SHALL render one six-section dossier (`now`, `conclusion`, `evidence`, `against`, `decision`, `delivery`) with a compact 4-proof strip (`neutral` on specimen), expandable `EvidenceCoverageBar`, numeric badges, plain-language timeline, `not_done`/`criticalOpenBlocksAdopt` beside `adopt`, and `composerSeat` actions frozen under faults. Terminal cases hide `compatible_drift` banners and distinguish `superseded`; error hints attribute non-`state.json` artifacts accurately.

#### Scenario: Middle-state continuity keeps existing evidence and interactive labs visible under recommendation lock

- **WHEN** `DecisionView` renders an active `not_ready` case carrying completed Basis counts, `studio.sources` with `readiness`, scenarios, panel verdicts, `research/plan.json`, `ValidationConditions`, or `STUDIO_LABS` data
- **THEN** the recommendation headline remains locked behind `canShowRecommendation`, deterministic `blockers`/`pack_compat` appear honestly in the `now` band, and already-completed evidence, interactive calculator labs, conditions, and ledger rows remain inspectable

#### Scenario: Ready Decision Desk restores critical conditions, crux falsifiers, gap impacts, candidates, and 4-tier intent receipts

- **WHEN** `DecisionView` renders a case with `ValidationConditions` (`critical` + `open`), `crux.status`/`crux.falsifier`, `gaps.impact`, `candidates` + PEV-C verdicts, settled `decisions`, `lineage.rerunCount`, and `feedback_notes`
- **THEN** the `against` section shows `crux.status`, `crux.falsifier`, `gaps.impact`, and candidate PEV-C summaries, and the `decision` section flags `critical` + `open` conditions blocking `adopt` alongside the 4-tier `userQuestions` + `DECISIONS.md` ledger receipt, `rerun` lineage hint, and collapsible non-authoritative feedback notes

#### Scenario: In-place composerSeat coordination reveals pending question panels and respects action freezes

- **WHEN** a live session has an active `userQuestions` `callId` or a writable draft fix action under healthy vs `sync_stale`/`disconnected` state
- **THEN** clicking the reveal trigger invokes optional `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` without switching away from `DecisionView`, draft CTAs fill `inputActions.setDraft(...)` with inline confirmation, and action controls disable when `!situation.canAct`

#### Scenario: Trust proof strip stays neutral on offline specimen and decision section speaks plain language

- **WHEN** Decision Desk renders `cafe-payback` (`readonly`, unlinked) versus a live case with recorded decisions, `instrument.not_done`, and open critical conditions
- **THEN** proofs 3 and 4 stay calm `neutral` on `cafe-payback`, `EvidenceCoverageBar` expands three `B-*` groups in-page, the decision timeline hides raw English enums (muting `DEC-*`/`call_id`), and `not_done`/`criticalOpenBlocksAdopt` sit directly beside `adopt`

#### Scenario: Terminal cases hide drift noise, distinguish superseded, and localize error attribution and clean export

- **WHEN** the UI renders a `closed`/`superseded` case with `compatible_drift`, an optional artifact read failure, a non-filename gate error, or strips digest bullets in clean export
- **THEN** drift banners stay hidden on terminal runs, `superseded` renders distinct status/dot, `unreadableRowHint` avoids blaming `state.json`, `gateFileNames` omits raw prose sentences, and clean export leaves no orphaned `-` bullets

### Requirement: Decision Studio renders evidence visuals, provenance hover, and read-only What-If

Decision Studio SHALL render provenance hover cards, an honest `SensitivityTornado`, an upgraded `PanelSpectrumMatrix` (normalized bilingual seat names, `other` count included, unavailable subagents filtered, live links hidden on specimen), `WhatIfLab` presets, `IterationDiffCard` from `iteration >= 1` with localized basis-unavailable text, and strategy-scoped `arDaysDelta` in `CashflowLab` without mutating disk.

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
