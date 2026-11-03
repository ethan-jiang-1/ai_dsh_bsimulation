## ADDED Requirements

### Requirement: One resolver decides what a workspace input is

`bsim` SHALL resolve an explicit, environment, or recorded workspace path through
one shared function. A path that qualifies as a run set and does not also
qualify as a workspace SHALL be refused with the parent project directory in the
message, and SHALL NOT be read as a project with a nested `runs/`. Every read
command and `bsim doctor` SHALL use that function, so one input cannot produce
two answers.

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
