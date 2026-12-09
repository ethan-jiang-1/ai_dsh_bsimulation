# Spec Delta

## MODIFIED Requirements

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing string in the cockpit client bundle SHALL come from the
bilingual `bizsim` dictionary in both `zh` and `en` with identical key sets, zero
CJK literals outside `zh`, and zero engineering jargon leaks. A rendered
sentence SHALL be one template with placeholders rather than fragments glued
together in TSX, and a relative timestamp SHALL use the locale its copy is
rendered in (the dictionaries' resolved `zh`/`en`), not a host tag the
dictionaries do not ship.

#### Scenario: Dictionary parity and zero literal CJK outside zh dictionary

- **WHEN** the cockpit client bundle and dictionaries are audited
- **THEN** every static dictionary key resolves in both `zh` and `en` and no CJK literal exists outside the `zh` dictionary

#### Scenario: Commercial vocabulary purification and hover audit tooltips

- **WHEN** the cockpit surfaces render tabs, document links, Decision Desk audit counts, What-If KPIs, expert artifact buttons, settings, and read-only viewer notices in `zh` and `en`
- **THEN** commercial labels replace internal jargon (`tab.guide` as `Decision Brief` / `商业决策简报`, `view.decision` as `Decision Desk` / `决策台`, `brief.final`, evidence docs, `view.instrument`, `studio.criteriaTitle`, `studio.whatIf*`, `D-ID`/`DEC`, `cases.newSession`, `H0`/`PEV-*`, expert artifact buttons, settings/readonly copy) while raw paths or formula IDs stay inspectable via `title` tooltips

#### Scenario: A rendered sentence is one template and the clock matches its language

- **WHEN** a count, a dissent label, a PEV summary, a reliability clause, a
  readiness badge, a document action, or a relative timestamp renders in `zh`,
  `en`, or a host locale the dictionaries do not ship
- **THEN** the sentence keeps its classifier/word order in both languages, and
  the timestamp uses the same locale as the copy around it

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
