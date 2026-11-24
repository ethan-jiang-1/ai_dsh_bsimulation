## ADDED Requirements

### Requirement: A brief scalar is a single line

Every string value in `assessment/DECISION.json` SHALL be free of CR/LF; validation SHALL fail naming the field path when one carries a line break.

#### Scenario: A folded confidence reason

- **WHEN** `call.confidence_reason` carries a newline
- **THEN** validation fails naming `call.confidence_reason` and `bsim brief --write` refuses
