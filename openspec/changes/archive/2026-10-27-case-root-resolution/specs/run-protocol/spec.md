# Spec Delta

## ADDED Requirements

### Requirement: A case cannot be created inside a DSH-owned root

`bsim init` and `bsim index` SHALL refuse a case root inside the pack, the
profiles tree, `$DSH_HOME/sessions`, `$DSH_HOME/bizsim`,
`workspace-documents`, or the home root itself. A case under the OS home but
outside those roots SHALL be allowed.

#### Scenario: A session-state path

- **WHEN** `bsim init $DSH_HOME/sessions/x --bp ... --type ...` runs
- **THEN** it fails before writing and names the session root

#### Scenario: A user case root

- **WHEN** a case is initialized under `<OS home>/BizSim/cases/case-x`
- **THEN** it succeeds

#### Scenario: An index inside a protected root

- **WHEN** `bsim index $DSH_HOME/bizsim` runs
- **THEN** it fails before writing `INDEX.md`
