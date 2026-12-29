## MODIFIED Requirements

### Requirement: Unified right-sidebar tab is read-only, discoverable, and session-local

The client SHALL mount one read-only session-local right-sidebar tab (`Brief | Process` primary tabs; `settings` reachable as secondary view via back-to-brief bar and an accessible `CockpitHub` header icon button), register its additive guide card at `order: 5`, tolerate `null` settings/readiness, keep composer `SettingsEntry` hidden on blank and case-bound sessions, and consume one-shot auto-open after surface adoption.

#### Scenario: Unified tab stays read-only, tolerates null payloads, and waits for surface adoption

- **WHEN** the right-sidebar tab opens with `null` settings/readiness, receives a pending HITL ask, or auto-opens from Cases
- **THEN** it renders read-only with strictly 2 primary segmented tabs (`brief | process`), maps legacy `decision` navigation back to `brief`, exposes a secondary settings icon button in `CockpitHub` header that switches into `settings` with a back-to-brief bar, names the next HITL ask, registers the additive guide at `order: 5`, hides `SettingsEntry` when a session is bound to an active case, and consumes its one-shot auto-open token only after surface adoption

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
