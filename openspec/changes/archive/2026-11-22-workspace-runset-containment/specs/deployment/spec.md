# Spec Delta — deployment

## MODIFIED Requirements

### Requirement: One resolver decides what a workspace input is

`bsim` SHALL resolve an explicit, environment, or recorded workspace path through one
shared function. A run set that is not also a workspace SHALL be refused with the parent
project directory named, and SHALL NOT be read as a project with a nested `runs/`. A run
bundle SHALL be refused the same way, and a valueless `--workspace` SHALL be a usage error,
not a fallback. Every read command, `bsim doctor`, and the host's cases read SHALL use it;
`runs` SHALL be a real directory in the workspace.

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

#### Scenario: A symlinked run set path

- **WHEN** `<workspace>/runs` is a symbolic link and a read command or `bsim doctor`
  resolves `<workspace>`
- **THEN** it exits non-zero, names the link and its target, and reads or lists no
  run through the link

#### Scenario: The cases route refuses a symlinked run set

- **WHEN** `POST /bizsim/cases` receives a workspace whose `runs/` is a symbolic link
- **THEN** it answers 400 naming the link, and lists no run from outside the workspace

### Requirement: A workspace write refuses a run set

Every command that creates or records a workspace SHALL apply the same run-set
refusal as the read resolver: `bsim init`, `bsim setup`, `bsim adopt`, and the
host's new-case route SHALL NOT read a run set as a project directory. A run set
passed as `--workspace` SHALL fail with the parent directory named and SHALL
write nothing, so product data cannot be scattered into a nested `<runSet>/runs`
that no read command lists. A symlinked or non-directory `runs` SHALL be refused
before any write.

#### Scenario: init refuses a run set and writes nothing

- **WHEN** `bsim init --workspace <project>/runs` runs with a valid BP and type
- **THEN** it exits non-zero, names `<project>`, and `<project>/runs/runs` does
  not exist afterwards

#### Scenario: The host route refuses the same input

- **WHEN** the new-case route receives a workspace that qualifies as a run set
- **THEN** it answers a refusal code instead of creating a case under a nested run
  set

#### Scenario: A project directory still creates a run

- **WHEN** `--workspace` names a project whose `runs/` qualifies
- **THEN** the run lands at `<workspace>/runs/case-<slug>` as before

#### Scenario: A symlinked run set is refused before the first write

- **WHEN** `bsim init`, `bsim adopt`, the new-case route, or the settings route
  receives a workspace whose `runs/` is a symbolic link
- **THEN** it fails naming the link and its target, writes nothing through the
  link, and the link target is unchanged

#### Scenario: A non-directory run set path is refused

- **WHEN** `<workspace>/runs` exists as a regular file
- **THEN** the command fails naming the path, and no case directory or settings
  file is created beside it
