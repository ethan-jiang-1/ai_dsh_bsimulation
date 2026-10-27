# Spec Delta

## ADDED Requirements

### Requirement: A case continues under a compatible pack by explicit acceptance

A state write SHALL continue under a different pack only after the current
identity is accepted for a `run_schema_version` within the supported range. A
same-schema digest difference SHALL fail and name `bsim accept-pack`; a schema
outside the range SHALL fail closed and name the range.

#### Scenario: Same schema, different pack

- **WHEN** a v10 case runs under a pack with a different behavior digest and no
  `pack_accept`
- **THEN** `bsim advance` fails and names `bsim accept-pack`

#### Scenario: The accept record

- **WHEN** `bsim accept-pack` succeeds
- **THEN** `state.pack_accept` carries the digest, behavior digest, assets
  digest, version, schema, and time, and `logs/checks.md` gains a row

#### Scenario: Accept then continue

- **WHEN** the same case runs `bsim accept-pack` and then `bsim advance`
- **THEN** `pack_accept` records the current identity and the write continues

#### Scenario: Unsupported schema

- **WHEN** a case's `run_schema_version` is below the supported minimum
- **THEN** every state-writing command fails and names the supported range

#### Scenario: A legacy case

- **WHEN** a case has no `run_schema_version` and no `agent_pack`
- **THEN** it remains `unpinned` and is not reported as a mismatch

### Requirement: A case migrates by copy-forward

`bsim migrate-case <old> <new>` SHALL copy a case to a new directory and write a
new identity: the target basename as `run_id`, a fresh `created_at`, a cleared
`session_id`, the current pack identity, no `pack_accept`, and a
`migrated_from` record naming the source run id, schema, digest, session, and
time. It SHALL NOT modify the source case. It SHALL refuse a non-empty target,
a target inside the source, and an unsupported source schema.

#### Scenario: A clean migration

- **WHEN** a supported v10 case migrates to an empty target
- **THEN** the new case has the new run id, no session, a `migrated_from` row,
  and the source `state.json` is byte-identical

#### Scenario: A non-empty target

- **WHEN** the target contains a file
- **THEN** the command fails before writing and the source is unchanged

#### Scenario: An unsupported source

- **WHEN** the source schema is outside the pack's supported range
- **THEN** the command fails and names the range
