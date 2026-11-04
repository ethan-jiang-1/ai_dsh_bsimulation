# Spec Delta

## ADDED Requirements

### Requirement: A rejected init leaves the workspace unchanged

`bsim init` SHALL validate its workspace, slug, BP, and run type before it
creates any run-set file (the `runs/` directory, `.gitignore`, or the run-set
marker), and a rejected invocation SHALL leave the workspace unchanged.

#### Scenario: Invalid input leaves a fresh workspace untouched

- **WHEN** `bsim init --workspace W --slug BAD_SLUG` runs against a workspace
  with no run set
- **THEN** it exits non-zero and `W/runs` does not exist

#### Scenario: Invalid input leaves an existing run set unchanged

- **WHEN** `bsim init` runs with an invalid slug, a missing BP, or an
  unsupported run type against a workspace with an existing run set
- **THEN** it exits non-zero and the marker, `.gitignore`, and existing cases
  are byte-identical

#### Scenario: Concurrent init of one slug has one winner

- **WHEN** two `bsim init` processes create the same slug concurrently
- **THEN** exactly one case exists, the loser leaves no residue, and the
  winner's `state.json` is readable

### Requirement: A failed adopt leaves no partial case

`bsim adopt` SHALL copy a case through a staging directory and verify the copy
before the target becomes visible, and SHALL leave no `case-*` directory when
the copy or verification fails.

#### Scenario: A failed adopt leaves no partial case

- **WHEN** `bsim adopt` fails while copying or verifying the source
- **THEN** no `case-*` directory is created under `<workspace>/runs/`, no
  staging directory remains, and the source is unchanged
