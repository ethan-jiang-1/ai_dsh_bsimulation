# platform/distribution Delta Specification

## ADDED Requirements

### Requirement: Bundled specimens track current RUN_SCHEMA_VERSION and pass all specimen gates

The pack verification gate SHALL verify that `packages/bizsim-pack/specimens/` is a real readable directory containing at least one bundled specimen, and that every entry passes `resolveBundledSpecimen` (`session_id: null`, symlink containment, and all 14 `SPECIMEN_GATES`) with `state.run_schema_version` equal to the current `RUN_SCHEMA_VERSION`.

#### Scenario: Bundled specimen at current schema passes and stale or invalid specimen fails

- **WHEN** `checkPack` runs against a pack root whose `specimens/` contains a clean `v14` specimen (`session_id: null`), or when `state.run_schema_version` is downgraded to `12`, `session_id` is non-null, or `specimens/` is missing or symlinked
- **THEN** the clean current-schema specimen passes, while the downgraded version, leaked `session_id`, and missing or symlinked `specimens/` each fail `checkPack` with an explicit error
