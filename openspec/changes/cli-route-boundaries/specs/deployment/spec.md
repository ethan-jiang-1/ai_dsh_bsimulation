## MODIFIED Requirements

### Requirement: One resolver decides what a workspace input is

`bsim` SHALL resolve an explicit, environment, or recorded workspace path through one
shared function. A run set that is not also a workspace SHALL be refused with the parent
project directory named, and SHALL NOT be read as a project with a nested `runs/`. A run
bundle SHALL be refused the same way, and a valueless `--workspace` SHALL be a usage error,
not a fallback. Every read command and `bsim doctor` SHALL use that function.

#### Scenario: A run set passed as the workspace

- **WHEN** `bsim list --workspace <project>/runs` runs
- **THEN** it exits non-zero and names `<project>` as the directory to pass

#### Scenario: Doctor refuses the same input

- **WHEN** `bsim doctor --workspace <project>/runs` runs
- **THEN** the environment check fails rather than passing a `runs/runs` path
  that does not exist

#### Scenario: A project directory still works

- **WHEN** `--workspace` names a directory whose `runs/` qualifies, or an ancestor
  of one
- **THEN** the run set is `<workspace>/runs` and the command behaves as before

#### Scenario: A run bundle passed as the workspace

- **WHEN** `bsim list --workspace <workspace>/runs/case-x` runs
- **THEN** it exits non-zero, names the run bundle, and writes no `runs/` inside it

#### Scenario: A valueless workspace flag

- **WHEN** `bsim list --workspace` runs with nothing after the flag
- **THEN** it exits non-zero naming the missing value, instead of falling back to an ancestor

### Requirement: The case archive lives under the workspace's run set

The archive SHALL be `<workspace>/runs/.archive/<basename>__<utc>/` with a sidecar
`<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep ignoring dot directories,
so an archived case is not an active case. The archive SHALL NOT be a new workspace or a
second state store. A default restore SHALL use the sidecar basename and stay directly under
the original runs root. A purge SHALL append its audit row before deleting, so a failed
audit leaves the case and sidecar in place.

#### Scenario: List after archive

- **WHEN** a run is archived under the workspace's run set
- **THEN** `bsim list` does not show it and the run set has no new state file

#### Scenario: Restore target

- **WHEN** the original basename already exists
- **THEN** restore fails and leaves the archived case in `.archive`

#### Scenario: A sidecar basename cannot escape runs

- **WHEN** the sidecar's `original_basename` contains `..` or a path separator
- **THEN** the default restore stays directly under `<workspace>/runs` and never
  writes outside it

#### Scenario: A failed purge audit

- **WHEN** the audit append fails while purging
- **THEN** the purge fails naming the audit and the archived case and sidecar remain

## ADDED Requirements

### Requirement: A command validates its flags and paths before acting

Every `bsim` command SHALL reject a malformed invocation before it writes or deletes: a
boolean flag SHALL NOT consume the next positional, a required positional SHALL be present,
and a path flag that needs a value SHALL carry one. A write target SHALL be judged by its own
path, not by a symlink's resolution; a symlink target SHALL be refused. A refusal SHALL exit 2
and leave the filesystem unchanged.

#### Scenario: A boolean flag before a positional

- **WHEN** `bsim adopt --move <caseDir> --workspace <project>` runs
- **THEN** `<caseDir>` is the source and `--move` is true

#### Scenario: A missing positional

- **WHEN** `bsim adopt --workspace <project>` runs without a case directory
- **THEN** it exits 2 naming the missing argument and deletes nothing

#### Scenario: A symlinked write target

- **WHEN** a write target is a symlink that resolves outside the path being written
- **THEN** the command refuses, leaves the outside file unchanged, and does not replace the link
