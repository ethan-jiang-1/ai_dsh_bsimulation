# Spec Delta — deployment

## ADDED Requirements

### Requirement: Every DSH-owned home is a protected root

`bsim init`, `bsim setup`, and the workspace/case-root guards SHALL protect every
DSH-owned home: the configured home (`BSIM_HOME` or `DSH_HOME`) and the default
`~/.dsh`. A case root or workspace inside any protected home, or its `profiles`,
`sessions`, `bizsim`, or `workspace-documents` subroot, SHALL be refused before
the first write. A home at or inside `~/.dsh` SHALL count as the global home for
the `--allow-global` check.

#### Scenario: A configured home and the default

- **WHEN** `DSH_HOME` names a custom home while `$HOME/.dsh` also exists, and
  `bsim init` or `bsim setup` names `$HOME/.dsh` as the workspace
- **THEN** it exits non-zero, names the default home, and writes no run set or
  setup record

#### Scenario: A nested home

- **WHEN** `bsim setup --home "$HOME/.dsh/nested"` runs without
  `--allow-global`
- **THEN** it exits non-zero, names the global home, and writes no setup record

#### Scenario: A custom home workspace

- **WHEN** the workspace is inside the configured home or under the OS home but
  outside any `.dsh` home
- **THEN** the configured-home refusal still applies, and the outside project
  still initializes

#### Scenario: Explicit global override

- **WHEN** `bsim setup --home "$HOME/.dsh" --allow-global` runs with a valid
  profile
- **THEN** the exact global home remains writable as before
