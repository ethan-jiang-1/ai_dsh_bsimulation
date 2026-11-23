## ADDED Requirements

### Requirement: Basis digest calculation fails closed on corrupt state or non-object sources ledger

`basisDigest` SHALL treat a missing `state.json` (`ENOENT`) as `basis_digest_version = 1`, MUST fail closed when `state.json` exists but is corrupt, escaping, or unreadable, and `canonicalLedger` MUST reject malformed or non-object `basis/sources.json` (such as `null`) without falling back to raw text.

#### Scenario: Corrupt state.json and null basis/sources.json fail bsim digest

- **WHEN** `bsim digest <runDir>` is invoked on a case with corrupt `{bad json` in `state.json` or `null` in `basis/sources.json`
- **THEN** the command fails with a non-zero exit code and explicit error message instead of emitting a v1 digest
- **AND** valid v1 and v2 cases produce identical digests as before
