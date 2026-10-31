# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: A case cannot be created inside a DSH-owned root

`bsim init` and `bsim index` SHALL refuse a workspace inside the pack, the
profiles tree, `$DSH_HOME/sessions`, `$DSH_HOME/bizsim`,
`workspace-documents`, or the home root itself, and SHALL create a run bundle
only under `<workspace>/runs/`. A workspace under the OS home but outside those
roots SHALL be allowed.

#### Scenario: A session-state path

- **WHEN** `bsim init --workspace $DSH_HOME/sessions/x --bp ... --type ...` runs
- **THEN** it fails before writing and names the session root

#### Scenario: A user case root

- **WHEN** a run is initialized in a workspace under `<OS home>/project`
- **THEN** it succeeds at `<OS home>/project/runs/case-<slug>`

#### Scenario: An index inside a protected root

- **WHEN** `bsim index $DSH_HOME/bizsim` runs
- **THEN** it fails before writing `INDEX.md`
