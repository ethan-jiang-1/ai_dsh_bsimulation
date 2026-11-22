# Spec Delta — run-protocol

## ADDED Requirements

### Requirement: An imported case carries no foreign session pointer

`bsim import` SHALL write the created case's `state.json` with `session_id: null` and
a `migrated_from` row naming the source run id, schema, pack digest, session id, and
time. It SHALL NOT copy a session pointer the importing home cannot resolve. Every
other file SHALL be written from the verified archive unchanged, and the manifest and
hash checks SHALL be unchanged.

#### Scenario: A case exported with a session

- **WHEN** a case whose `state.session_id` names a session in another home is exported
  and imported
- **THEN** the imported `state.session_id` is null, `migrated_from.session_id` is the
  source id, and every other file matches the archive

#### Scenario: The trace gate after an import

- **WHEN** `bsim check --gate trace` runs on the imported case
- **THEN** it reports that no session is linked and names how to link one, and it does
  not report a missing log for the source session

#### Scenario: A case with no session

- **WHEN** the exported case has no `state.session_id`
- **THEN** the import succeeds and still records `migrated_from` with a null source
  session

#### Scenario: The manifest is still verified

- **WHEN** the archive's bytes disagree with its manifest
- **THEN** the import fails before writing anything, as before
