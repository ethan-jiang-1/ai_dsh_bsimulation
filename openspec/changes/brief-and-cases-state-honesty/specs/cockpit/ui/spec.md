# Spec Delta

## MODIFIED Requirements

### Requirement: Decision view and brief surface present evidence, countercase, and HITL cues

The client SHALL register one session-local Decision view preferring
`run.question` in its topbar, rendering friendly What-If KPI labels, localized
audit counts, executive brief, countercase, gaps, and next step. Active
`not_ready` runs SHALL render live progress; active pending HITL asks in `Brief`
SHALL show a read-only return-to-chat cue; and `Process` SHALL omit duplicated
`gaps` and `trigger` sections while localizing subagent roles.

#### Scenario: Brief surface preserves currency signs, explains human gaps, and highlights pending H1/H2

- **WHEN** the Decision view or right-sidebar Brief renders a ready brief with currency `$` amounts, an unreadable brief, an active in-progress `not_ready` brief, or a pending H1/H2 ask
- **THEN** currency `$` signs stay intact, unreadable briefs are named explicitly, active `not_ready` briefs render a live in-progress card with phase rail, business question summary, human gaps, draft CTA, and folded technical details, and pending H1/H2 asks highlight decision sections

#### Scenario: Commercial Decision Desk, deduplicated Process, and read-only HITL return cue

- **WHEN** Decision Desk, right-sidebar `Brief`, and `Process` render a ready case with pending active HITL, What-If metrics, and subagent chats
- **THEN** Decision Desk headlines `run.question` and shows friendly KPI labels with `metric_id (formula_ref)` tooltips, `Brief` displays a strictly read-only return-to-chat guidance cue, and `Process` omits duplicated `gaps` and `trigger` while localizing subagent role names

#### Scenario: Blocked, legacy, and waiting states are told as they are

- **WHEN** the projection reports `ask.hitl.type = blocked`, `legacy = true`, or a
  `not_ready` run whose only next step is a pending human answer
- **THEN** the Brief names the block reason and drops the decision options, the
  legacy case carries a read-only notice and drops the decision options, and the
  waiting run says it waits for the answer instead of claiming progress

### Requirement: Cases hub lists, groups, previews, and opens cases read-only

The `Cases` hub SHALL list and group project cases read-only by manager action,
highlight only the active bound run, attribute an unreadable
`decisions/DECISIONS.md` as well as an unreadable `state.json` (including a closed
case whose ledger no pending ask would otherwise read), preview by run path with
`Escape` dismissal, declutter normal `CaseCard` items to four commercial cues,
and present a zero-jargon empty state.

#### Scenario: Cases hub groups cases, distinguishes unreadable files, and previews by run path

- **WHEN** `Cases` displays active/needs-you/closed cases, an unreadable `DECISIONS.md` vs `state.json`, a missing/stale `sessionId` preview, or keyboard `Escape`
- **THEN** cases group by manager action, unreadable files attribute the exact failing artifact for every run (not only when a pending ask reads it), previews load by run path, and `Escape` dismisses the preview regardless of focus

#### Scenario: Cases empty state centers starting a commercial simulation with folder selection secondary

- **WHEN** `Cases` renders with zero cases across registered workspaces
- **THEN** the empty state speaks in commercial terms, offers the primary action to start the first simulation, and tucks local project-folder picking inside a secondary disclosure while still handling picker cancellation and timeout recovery

#### Scenario: Four-cue CaseCard declutter hides single-workspace and healthy linked noise while preserving stale attribution

- **WHEN** `Cases` renders live linked, stale, and unreadable cases across one versus multiple workspaces
- **THEN** normal cards surface only the commercial question (with slug on `title`), recommendation/attention/current badges (plus `stale`/`unlinked` only when abnormal), phase + relative time, and one `Open` action, hiding the workspace pill on single-workspace setups and hiding `cases.linked` on healthy cards
