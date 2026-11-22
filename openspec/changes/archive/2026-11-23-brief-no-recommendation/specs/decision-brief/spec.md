# Spec Delta — decision-brief

## ADDED Requirements

### Requirement: An empty recommendation is a legal brief state

A brief whose `ask.recommended` is absent, `null`, or an empty/whitespace-only string
SHALL be a valid brief: readiness SHALL NOT report `ask.recommended` as missing, and
the Brief SHALL say that no option is recommended. A non-empty `ask.recommended` SHALL
still name an option label or a valid option index, and the document SHALL still carry
at least two options.

#### Scenario: An empty recommendation

- **WHEN** `assessment/DECISION.json` carries `ask.recommended: ""` and is otherwise valid
- **THEN** readiness is not `missing:ask.recommended`, and the Brief renders the
  no-recommendation copy

#### Scenario: An omitted recommendation

- **WHEN** the ask omits `recommended` entirely
- **THEN** the brief is valid and renders the same no-recommendation state

#### Scenario: A value that names no option

- **WHEN** `ask.recommended` is a non-empty string that is not an option label
- **THEN** the brief is not ready and the error names `ask.recommended`

#### Scenario: A valid recommendation

- **WHEN** `ask.recommended` equals an option label or an option index
- **THEN** the Brief tags that option as recommended, as before
