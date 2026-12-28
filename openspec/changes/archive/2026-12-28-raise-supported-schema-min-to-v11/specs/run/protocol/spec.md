## MODIFIED Requirements

### Requirement: BP and Basis are frozen with source provenance and digest fail-closed

`bsim init` SHALL freeze `input/BP.md` with basename, `bp_sha256`, and timestamp. After `basis`, `basis_digest` SHALL freeze `BASIS.md`, `basis.json`, and `sources.json`. `bsim digest` treats absent `state.json` as v1 and fails closed on corrupt inputs. `SUPPORTED_SCHEMA_MIN` SHALL be `11` (`v11..v14`); out-of-range schemas SHALL fail closed rather than report corrupt `state.json`.

#### Scenario: Post-freeze mutation and corrupt digest inputs fail closed

- **WHEN** Basis content changes after freeze, or `bsim digest` runs on corrupt `state.json` or `null` in `basis/sources.json`
- **THEN** post-freeze changes fail the structure gate and corrupt digest inputs exit non-zero with explicit diagnostics

#### Scenario: Out-of-range future or retired schemas report incompatible without corrupt-state errors

- **WHEN** a run carries `run_schema_version` below `SUPPORTED_SCHEMA_MIN` or above `RUN_SCHEMA_VERSION` (including future phase, status, method, or digest version values)
- **THEN** reading state preserves the envelope, gates fail closed on `>CURRENT` naming the supported range, and cockpit projection reports `pack_compat.status: "incompatible"` with readable `FINAL.md` instead of corrupt-state errors

#### Scenario: Retired pre-v11 schemas fail closed while v11..v14 remain supported

- **WHEN** a run declares a retired version below `SUPPORTED_SCHEMA_MIN` (`11`) versus a version inside `v11..v14`
- **THEN** compatibility checks and mutators (`checkAgentPack`, `mutateState`, `accept-pack`, `migrate-case`) reject retired schemas naming `v11..v14`, projection marks them read-only `incompatible`, and `v11..v14` runs remain supported without disk migration
