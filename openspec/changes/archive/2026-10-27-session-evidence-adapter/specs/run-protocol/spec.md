# Spec Delta

## ADDED Requirements

### Requirement: Session-log access uses one supported-generation adapter

`bsim` SHALL read DSH session logs through one adapter that declares the
supported generations. A directory whose only log is another `session.vN`
generation SHALL fail with the supported list and the pack's host range. A
header read SHALL decompress frames only until the `session` event. Session cwd
comparisons SHALL use canonical paths.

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

### Requirement: The trace gate identifies a Lead run without prompt prose

The `trace` gate SHALL pass when the linked log has `agentPreset: lead`, the
Lead tool face (`ask_user_question`, `present`, `spawn_teammate`), an assistant
message, and a last `turn/end`. It SHALL NOT require a specific system-prompt
string.

#### Scenario: A Lead run without the prose marker

- **WHEN** the log has the Lead preset and tool face but the system text does
  not contain a BizSim persona string
- **THEN** the trace gate passes

#### Scenario: A missing tool face

- **WHEN** the log omits `present`
- **THEN** the trace gate fails and names the missing tool

#### Scenario: A non-Lead preset

- **WHEN** the log records another preset
- **THEN** the trace gate fails
