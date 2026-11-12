# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: A case cannot be created inside a DSH-owned root

`bsim init`, `createCase`, and the run-settings write path SHALL refuse a
workspace inside the pack, the profiles tree, `$DSH_HOME/sessions`,
`$DSH_HOME/bizsim`, `workspace-documents`, or the home root itself; SHALL refuse
a filesystem root; and SHALL refuse a run bundle (a directory carrying
`state.json` at its root), naming the parent project directory. They SHALL
create a run bundle only under `<workspace>/runs/`. A workspace under the OS home
but outside those roots SHALL be allowed.

#### Scenario: A session-state path

- **WHEN** `bsim init --workspace $DSH_HOME/sessions/x --bp ... --type ...` runs
- **THEN** it fails before writing and names the session root

#### Scenario: A user workspace

- **WHEN** a run is initialized in a workspace under `<OS home>/project`
- **THEN** it succeeds at `<OS home>/project/runs/case-<slug>`

#### Scenario: An index inside a protected root

- **WHEN** `bsim index $DSH_HOME/bizsim` runs
- **THEN** it fails before writing `INDEX.md`

#### Scenario: A run bundle is not a workspace

- **WHEN** `bsim init --workspace <project>/runs/case-outer` or a settings POST
  names that case directory
- **THEN** it fails before writing and names `<project>` as the workspace

#### Scenario: The filesystem root is not a workspace

- **WHEN** a write command receives the filesystem root as its workspace
- **THEN** it fails before writing and asks for a project directory
