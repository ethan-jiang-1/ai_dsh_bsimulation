# Delta for cockpit

## ADDED Requirements

### Requirement: Cases detail preview loads by selected run path and surfaces projection errors

When rendering the read-only detail preview in `Cases` (`CaseDetailPane`), the client SHALL request projections by the selected case directory `selected.row.path` (`?run=...`) rather than by `selected.row.sessionId`, SHALL point the preview `FINAL` link to `/bizsim/final?run=<path>`, and SHALL display an explicit error state when the projection request fails without data (`view.error && !p`) rather than collapsing into the question-only empty state.

#### Scenario: Stale or missing sessionId still previews the selected run path

- **WHEN** a user selects a case card in `Cases` whose `row.sessionId` is missing, migrated, or rebound to another run
- **THEN** `CaseDetailPane` requests `/bizsim/projection?run=<selected.row.path>` and renders the brief and `/bizsim/final?run=<selected.row.path>` link cleanly
- **AND** when that projection request fails with `view.error`, `CaseDetailPane` displays a localized error message instead of the empty question box
