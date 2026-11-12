# Spec Delta — deployment

## MODIFIED Requirements

### Requirement: A rejected init leaves the workspace unchanged

`bsim init` SHALL validate its workspace, slug, BP, run type, language, and
question before it creates any run-set file (the `runs/` directory,
`.gitignore`, or the run-set marker), and a rejected invocation SHALL leave the
workspace unchanged. The question SHALL be non-empty and a single line.

#### Scenario: Invalid input leaves a fresh workspace untouched

- **WHEN** `bsim init --workspace W --slug BAD_SLUG` runs against a workspace
  with no run set
- **THEN** it exits non-zero and `W/runs` does not exist

#### Scenario: An invalid question leaves a fresh workspace untouched

- **WHEN** `bsim init` runs with an empty or multi-line question against a
  workspace with no run set
- **THEN** it exits non-zero before creating `W/runs`, `.gitignore`, or the
  marker

#### Scenario: Invalid input leaves an existing run set unchanged

- **WHEN** `bsim init` runs with an invalid slug, missing BP, unsupported run
  type, or invalid question against a workspace with an existing run set
- **THEN** it exits non-zero and the marker, `.gitignore`, and existing cases
  are byte-identical

#### Scenario: Concurrent init of one slug has one winner

- **WHEN** two `bsim init` processes create the same slug concurrently
- **THEN** exactly one case exists, the loser leaves no residue, and the
  winner's `state.json` is readable
