# Spec Delta

## ADDED Requirements

### Requirement: The case archive lives under the case root

The archive SHALL be `<case-root>/.archive/<basename>__<utc>/` with a sidecar
`<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep ignoring dot
directories, so an archived case is not an active case. The archive SHALL NOT
be a new case root or a second state store.

#### Scenario: List after archive

- **WHEN** a case is archived under the case root
- **THEN** `bsim list` does not show it and the case root has no new state file

#### Scenario: Restore target

- **WHEN** the original basename already exists
- **THEN** restore fails and leaves the archived case in `.archive`
