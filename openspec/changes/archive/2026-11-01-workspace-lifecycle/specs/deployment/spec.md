# Spec Delta — deployment

## MODIFIED Requirements

### Requirement: The case archive lives under the case root

The archive SHALL be `<workspace>/runs/.archive/<basename>__<utc>/` with a
sidecar `<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep
ignoring dot directories, so an archived case is not an active case. The archive
SHALL NOT be a new workspace or a second state store.

#### Scenario: List after archive

- **WHEN** a case is archived under the workspace's run set
- **THEN** `bsim list` does not show it and the run set has no new state file

#### Scenario: Restore target

- **WHEN** the original basename already exists
- **THEN** restore fails and leaves the archived case in `.archive`
