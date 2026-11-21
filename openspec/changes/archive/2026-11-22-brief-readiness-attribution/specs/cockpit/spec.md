# Spec Delta — cockpit

## ADDED Requirements

### Requirement: An unreadable brief is named as unreadable

When `assessment/DECISION.json` exists but cannot be parsed, the projection SHALL
return `not_ready` with `brief: null` and `errors[]`, and readiness SHALL carry
`completeness: unreadable:brief` with a `why` that names the read/parse failure,
distinct from the absent-file why. The Brief SHALL render the read failure, not
instruct the user to write a file that exists.

#### Scenario: A truncated brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** readiness is `unreadable:brief`, the `why` names the parse failure, and the Brief shows the read failure

#### Scenario: An absent brief

- **WHEN** `assessment/DECISION.json` does not exist
- **THEN** readiness stays `missing:brief` with the `not written` why

#### Scenario: A field-invalid brief

- **WHEN** the JSON parses but a required field is invalid
- **THEN** the existing field-level `missing`/`errors` path is used, not the unreadable branch
