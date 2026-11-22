# Spec Delta — deployment

## ADDED Requirements

### Requirement: A case move judges the path components it was named

`bsim import`, `bsim migrate-case`, and `bsim restore` SHALL refuse before writing
when an existing path component they were named is a symbolic link, and SHALL
name the link and its target. A missing component SHALL be created as a real
directory. The named boundary SHALL be `<workspace>` for `migrate-case` and
`restore --to`, the archived case itself for `bsim restore <archived>`, and the
target's parent for `import`; a symlink above it SHALL NOT fail the command.

#### Scenario: A symlinked archived case

- **WHEN** `bsim restore <archived>` names a symbolic link inside `.archive`
- **THEN** the command refuses naming the link and its target, moves nothing, and
  the real case keeps its bytes and gains no restore audit row

#### Scenario: A symlinked import parent

- **WHEN** `bsim import <tar> <ws>/link/case-x` runs and `<ws>/link` is a symbolic link
- **THEN** the command refuses naming the link and its target, creates no case
  outside the named parent, and leaves no staging directory

#### Scenario: A missing import parent

- **WHEN** the import parent does not exist and every existing component above it
  is a real directory
- **THEN** the parent is created and the case lands there as before

#### Scenario: A symlinked restore or migrate workspace

- **WHEN** `bsim restore <archived> --to <ws>/link/runs/x` or
  `bsim migrate-case <old> <ws>/link/runs/x` runs and `<ws>/link` is a symbolic link
- **THEN** the command refuses, moves and copies nothing, and the archived case or
  the source case stays where it was

#### Scenario: A real target parent still works

- **WHEN** the same three commands run against a real `<workspace>/runs/<case>`
  whose workspace, runs, and leaf are real directories
- **THEN** the case is created or moved there as before

#### Scenario: An alias above the boundary is not a failure

- **WHEN** the workspace is reached through a symbolic link above `<workspace>`
  (for example an OS temp alias)
- **THEN** the command is judged only on the components below that alias, so the
  behavior does not depend on the operating system
