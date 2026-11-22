# Spec Delta — deployment

## ADDED Requirements

### Requirement: Run-set bootstrap files are created, never followed

The run set's `.gitignore` and `.bizsim.json` SHALL be created only as new regular
files. A symbolic link at either name SHALL be refused by name before the first
write, and nothing outside the workspace SHALL be created or modified. An
existing regular file SHALL be kept as-is.

#### Scenario: A dangling gitignore symlink

- **WHEN** `<workspace>/runs/.gitignore` is a symbolic link to a nonexistent
  outside path and `bsim init` runs
- **THEN** the command fails naming the link, the outside path is not created,
  and the link is unchanged

#### Scenario: A symlinked marker

- **WHEN** `<workspace>/runs/.bizsim.json` is a symbolic link and `bsim init`
  runs
- **THEN** the command fails naming the marker and writes nothing through it

#### Scenario: A first run still writes both once

- **WHEN** `runs/` has neither file
- **THEN** `bsim init` writes `.gitignore` and `.bizsim.json` once, and a second
  run keeps them unchanged
