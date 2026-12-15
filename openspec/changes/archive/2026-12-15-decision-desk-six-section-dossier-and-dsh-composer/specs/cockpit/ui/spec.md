# Delta Specification: cockpit/ui

## ADDED Requirements

### Requirement: Decision Desk renders full-lifecycle six-section dossier and coordinates with DSH composerSeat

`DecisionView` SHALL render one unified six-section dossier (`now`, `conclusion`, `evidence`, `against`, `decision`, `delivery`) across `not_ready` and `ready` states with `canShowRecommendation` lock, restored conditions/crux/gaps/candidates/ledger, and lazy `userQuestionPanels.reveal()` plus in-place `composerSeat` actions frozen under faults.

#### Scenario: Middle-state continuity keeps existing evidence and interactive labs visible under recommendation lock

- **WHEN** `DecisionView` renders an active `not_ready` case carrying completed Basis counts, `studio.sources` with `readiness`, scenarios, panel verdicts, `research/plan.json`, `ValidationConditions`, or `STUDIO_LABS` data
- **THEN** the recommendation headline remains locked behind `canShowRecommendation`, deterministic `blockers`/`pack_compat` appear honestly in the `now` band, and already-completed evidence, interactive calculator labs, conditions, and ledger rows remain inspectable

#### Scenario: Ready Decision Desk restores critical conditions, crux falsifiers, gap impacts, candidates, and 4-tier intent receipts

- **WHEN** `DecisionView` renders a case with `ValidationConditions` (`critical` + `open`), `crux.status`/`crux.falsifier`, `gaps.impact`, `candidates` + PEV-C verdicts, settled `decisions`, `lineage.rerunCount`, and `feedback_notes`
- **THEN** the `against` section flags `critical` + `open` conditions blocking `adopt`, shows `crux.status`, `crux.falsifier`, `gaps.impact`, and candidate PEV-C summaries, and the `decision` section displays the 4-tier `userQuestions` + `DECISIONS.md` ledger receipt, `rerun` lineage hint, and collapsible non-authoritative feedback notes

#### Scenario: In-place composerSeat coordination reveals pending question panels and respects action freezes

- **WHEN** a live session has an active `userQuestions` `callId` or a writable draft fix action under healthy vs `sync_stale`/`disconnected` state
- **THEN** clicking the reveal trigger invokes optional `ctx.get('userQuestionPanels')?.reveal(sessionId, callId)` without switching away from `DecisionView`, draft CTAs fill `inputActions.setDraft(...)` with inline confirmation, and action controls disable when `!situation.canAct`
