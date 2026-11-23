## ADDED Requirements

### Requirement: Session log streaming readers skip non-object JSONL rows without crashing

`forEachSessionEvent` and `firstSessionEvent` SHALL ignore valid-JSON lines that are not plain objects (`null`, booleans, numbers, strings, and arrays), counting them toward `skipped` (`skippedLines`) rather than forwarding them to event visitors.

#### Scenario: Non-object JSONL rows do not crash summary, timeline, or findSessionEvent

- **WHEN** a session JSONL log contains valid object events interspersed with `null`, `123`, `"text"`, and `[]` lines
- **THEN** `summarizeSessionLog`, `sessionTimeline`, and `findSessionEvent` succeed without throwing `TypeError`
- **AND** `summarizeSessionLog` reports each skipped non-object line in `skippedLines`
