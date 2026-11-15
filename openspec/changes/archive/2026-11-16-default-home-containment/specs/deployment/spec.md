# Spec Delta — deployment

## ADDED Requirements

### Requirement: The resolved default home is a protected root

`bsim init` and `bsim setup` SHALL treat the resolved host home as a protected
root even when `BSIM_HOME` and `DSH_HOME` are unset; the spec's home precedence
falls back to `~/.dsh`. A workspace or case root at that home or its DSH-owned
subroots SHALL be refused before the first write.

#### Scenario: The default global home

- **WHEN** `DSH_HOME` and `BSIM_HOME` are unset and `HOME` points at an OS home
  with a `.dsh` directory, and `bsim init --workspace "$HOME/.dsh"` runs
- **THEN** it exits non-zero, names `$HOME/.dsh`, and creates no run set

#### Scenario: Setup with a local home

- **WHEN** `bsim setup --home H --workspace "$HOME/.dsh"` runs with
  `DSH_HOME`/`BSIM_HOME` unset
- **THEN** it refuses before writing the record and names the default home

#### Scenario: A sibling workspace

- **WHEN** the workspace is under the same OS home but outside `.dsh`
- **THEN** init creates the run and setup records it as before

#### Scenario: A DSH-owned subroot

- **WHEN** the target is under the resolved home's `profiles`, `sessions`,
  `bizsim`, or `workspace-documents`
- **THEN** init and setup refuse before the first write and name the subroot

#### Scenario: An explicit home

- **WHEN** `DSH_HOME` or `BSIM_HOME` names a home
- **THEN** a workspace inside that home is refused, and `portableCaseText`
  still rewrites only the explicitly named home
