## MODIFIED Requirements

### Requirement: A current-schema case requires the decision brief

A case at the current schema SHALL require `assessment/DECISION.json` at `simulated` and later phases, and the final gate SHALL require `## Decision brief`. New runs SHALL use the current `run_schema_version` (v13). An existing brief that fails to parse or does not parse to a JSON object SHALL fail as unreadable, never as missing.

#### Scenario: Current-schema brief presence and unreadable-vs-missing distinction

- **WHEN** a `v13` (or supported `v10`/`v11`/`v12`) run reaches `simulated`/`reviewed` without `assessment/DECISION.json`, or carries `null`/malformed JSON in `DECISION.json`
- **THEN** absence fails `structure` naming the missing brief, and corrupt/non-object JSON fails `brief` as unreadable
