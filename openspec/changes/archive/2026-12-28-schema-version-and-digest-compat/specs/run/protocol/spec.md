## MODIFIED Requirements

### Requirement: BP and Basis are frozen with source provenance and digest fail-closed

`bsim init` SHALL freeze `input/BP.md` with basename, `bp_sha256`, and timestamp. After `basis`, `basis_digest` SHALL freeze `BASIS.md`, `basis.json`, and `sources.json`. `bsim digest` treats absent `state.json` as v1 and fails closed on corrupt `state.json` or non-object `sources.json`. Reading out-of-range `<MIN`/`>CURRENT` schemas SHALL report unsupported-schema status rather than corrupt `state.json`, and gate evaluation SHALL fail closed on `>CURRENT`.

#### Scenario: Post-freeze mutation and corrupt digest inputs fail closed

- **WHEN** Basis content changes after freeze, or `bsim digest` runs on corrupt `state.json` or `null` in `basis/sources.json`
- **THEN** post-freeze changes fail the structure gate and corrupt digest inputs exit non-zero with explicit diagnostics

#### Scenario: Out-of-range future or retired schemas report incompatible without corrupt-state errors

- **WHEN** a run carries `run_schema_version` below `SUPPORTED_SCHEMA_MIN` or above `RUN_SCHEMA_VERSION` (including future phase, status, method, or digest version values)
- **THEN** reading state preserves the envelope, gates fail closed on `>CURRENT` naming the supported range, and cockpit projection reports `pack_compat.status: "incompatible"` with readable `FINAL.md` instead of corrupt-state errors

### Requirement: Case compass, entry skill, and bounded entry are derived from state

`CURRENT.md` SHALL derive deterministically from `state.json` (route/posture-aware, byte-identical), resolving schema version from `state.json` with `RUN_RECORD.md` fallback and treating unversioned runs as v0 (never defaulting to current schema) across compass, gate selection, and projections. Entry skill resolution SHALL map every reachable state to its Lead skill, and `AGENTS.md` SHALL stay within its byte budget.

#### Scenario: Compass derivation, entry skill resolution, and bounded router stay aligned

- **WHEN** `CURRENT.md` is derived and the entry skill is resolved across reachable states and routes
- **THEN** derivation is byte-identical, names the declared posture, resolves every reachable state to a shipped skill, and keeps `AGENTS.md` inside its entry budget

#### Scenario: Unversioned and record-fallback runs resolve explicit schema versions without defaulting to current

- **WHEN** an unversioned run (no `run_schema_version` in `state.json` or `RUN_RECORD.md`) or a state missing `run_schema_version` whose `RUN_RECORD.md` declares `v11` derives next gates or builds a projection
- **THEN** the unversioned run receives `v0` gates (omitting `brief`, `plan`, `record`, and `frame`), and the record-fallback run resolves to `v11`
