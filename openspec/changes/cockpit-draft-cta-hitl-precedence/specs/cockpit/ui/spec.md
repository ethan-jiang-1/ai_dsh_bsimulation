## MODIFIED Requirements

### Requirement: Decision view and brief surface present evidence, countercase, and HITL cues

The client SHALL register one session-local Decision view preferring
`run.question` in its topbar, rendering friendly What-If KPI labels, localized
audit counts, executive brief, countercase, gaps, and next step. Active
`not_ready` runs SHALL render live progress; their draft CTA SHALL render only
when the run has no pending HITL ask, because a pending ask is that run's next
step; active pending HITL asks in `Brief` SHALL take the draft CTA's place with a
read-only return-to-chat cue; and `Process` SHALL omit duplicated `gaps` and
`trigger` sections while localizing subagent roles.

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
