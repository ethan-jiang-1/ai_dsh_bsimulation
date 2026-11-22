# Spec Delta — run-protocol

## ADDED Requirements

### Requirement: The archive move is a real-directory operation

`bsim archive` SHALL judge the case source and the `.archive` destination as real
directories before writing a sidecar or moving anything. When the case source, an
existing `.archive`, or any component between the run set and either is a symbolic
link or a non-directory, the command SHALL refuse, name the path and its target,
and leave the case byte-identical — no sidecar, no audit row, and nothing outside
the run set. A plain run set SHALL archive and restore as before.

#### Scenario: A symlinked .archive destination

- **WHEN** `<workspace>/runs/.archive` is a symbolic link and `bsim archive <case> --yes` runs
- **THEN** the command refuses naming the link, writes no sidecar, leaves the case
  in the run set, and the link target receives nothing

#### Scenario: A symlinked case source

- **WHEN** the case argument is a symbolic link to a real case
- **THEN** the command refuses, the link and the real case are untouched, and no
  archive audit row is written into the original case

#### Scenario: A non-directory .archive

- **WHEN** a regular file occupies `<workspace>/runs/.archive`
- **THEN** the command refuses naming the path and the case stays in the run set

#### Scenario: A plain run set

- **WHEN** the source is a real case directory and `.archive` is absent or a real directory
- **THEN** the move, sidecar, and audit row land as before
