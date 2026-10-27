# Spec Delta

## ADDED Requirements

### Requirement: Case-root discovery consults the setup record

`bsim list` and `bsim index` SHALL resolve the case root in the order explicit
positional root, `BSIM_CASES`, the selected setup record's `casesRoot`, then
`./runs` with a warning. When more than one profile record exists and no
explicit or environment root is given, the command SHALL fail and name the
profiles. It SHALL NOT scan for cases.

#### Scenario: A setup-only shell

- **WHEN** setup recorded `/tmp/cases` and `bsim list` runs without a positional
  root or `BSIM_CASES`
- **THEN** it lists `/tmp/cases`

#### Scenario: An explicit root

- **WHEN** a positional root and `BSIM_CASES` disagree
- **THEN** the positional root wins

#### Scenario: Two profiles

- **WHEN** the registry holds `bizsim` and `bizsim-dev` and no root is given
- **THEN** the command fails and names both profiles

#### Scenario: No record

- **WHEN** no setup record exists and no root is given
- **THEN** the command uses `./runs` and prints a warning
