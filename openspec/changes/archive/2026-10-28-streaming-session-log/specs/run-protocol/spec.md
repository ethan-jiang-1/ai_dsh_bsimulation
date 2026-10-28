# Spec Delta

## MODIFIED Requirements

### Requirement: Session-log access uses one supported-generation adapter

`bsim` SHALL read DSH session logs through one adapter that declares the
supported generations. A directory whose only log is another `session.vN`
SHALL fail with the supported list and the host range. A header read SHALL
decompress only until the `session` event. Summary, timeline, and present scans
SHALL process events incrementally, so memory is bounded by the largest event; a
line split across chunks or frames SHALL parse once. Session cwd comparisons
SHALL use canonical paths.

#### Scenario: A v4 log

- **WHEN** a case links a session whose log is v4
- **THEN** the link and trace resolve it as before

#### Scenario: An unsupported generation

- **WHEN** the session directory contains only `session.v5.jsonl`
- **THEN** the command fails and names the supported v3/v4 generations

#### Scenario: A multi-frame header

- **WHEN** the `session` event is in the second frame of a zstd log
- **THEN** the header is read without decompressing the remaining frames

#### Scenario: A symlinked case

- **WHEN** the case directory is a symlink to the session cwd
- **THEN** the cwd comparison matches by canonical path

#### Scenario: A line split across frames

- **WHEN** one JSON line spans two zstd frames
- **THEN** the adapter parses it once

#### Scenario: A scan stops at the first match

- **WHEN** a present event appears before the end of a long log
- **THEN** the scan stops there instead of reading the rest
