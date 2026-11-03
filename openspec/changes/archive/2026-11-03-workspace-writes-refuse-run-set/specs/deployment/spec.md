## ADDED Requirements

### Requirement: A workspace write refuses a run set

Every command that creates or records a workspace SHALL apply the same run-set
refusal as the read resolver: `bsim init`, `bsim setup`, `bsim adopt`, and the
host's new-case route SHALL NOT read a run set as a project directory. A run set
passed as `--workspace` SHALL fail with the parent directory named and SHALL
write nothing, so product data cannot be scattered into a nested `<runSet>/runs`
that no read command lists.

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
