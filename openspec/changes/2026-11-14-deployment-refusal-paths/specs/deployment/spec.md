# Spec Delta — deployment

## MODIFIED Requirements

### Requirement: A rejected init leaves the workspace unchanged

`bsim init` SHALL validate its workspace, slug, BP, run type, language, and
question before it creates any run-set file (the `runs/` directory,
`.gitignore`, or the run-set marker), and a rejected invocation SHALL leave the
workspace unchanged. The question SHALL be non-empty and a single line. The BP
SHALL be readable, not merely present and a file.

#### Scenario: Invalid input leaves a fresh workspace untouched

- **WHEN** `bsim init --workspace W --slug BAD_SLUG` runs against a workspace
  with no run set
- **THEN** it exits non-zero and `W/runs` does not exist

#### Scenario: An invalid question leaves a fresh workspace untouched

- **WHEN** `bsim init` runs with an empty or multi-line question against a
  workspace with no run set
- **THEN** it exits non-zero before creating `W/runs`, `.gitignore`, or the
  marker

#### Scenario: An unreadable BP leaves a fresh workspace untouched

- **WHEN** `bsim init` runs with a BP path that exists and is a file but cannot
  be read against a workspace with no run set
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

### Requirement: The case archive lives under the workspace's run set

The archive SHALL be `<workspace>/runs/.archive/<basename>__<utc>/` with a
sidecar `<basename>__<utc>.json`. `bsim list` and `bsim index` SHALL keep
ignoring dot directories, so an archived case is not an active case. The archive
SHALL NOT be a new workspace or a second state store. A restore without an
explicit target SHALL use the sidecar basename only and SHALL keep the target
directly under the original runs root; a sidecar value that would leave that root
SHALL be reduced to its basename or refused.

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
