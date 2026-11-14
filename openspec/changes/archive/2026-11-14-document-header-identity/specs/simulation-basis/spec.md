# Spec Delta — simulation-basis

## MODIFIED Requirements

### Requirement: The Basis digest covers the source ledger

When `basis/sources.json` exists, `basis_digest` SHALL include it with
`BASIS.md` and `basis.json`. With `basis_digest_version: 2`, the `readiness`
cell SHALL be canonicalized by header name, compared after trimming and
case-folding, so a readiness-only change leaves the digest unchanged. Version 1
or absent SHALL keep the legacy rule. A content change after freeze SHALL fail
the structure gate; a run without the ledger SHALL keep the two-file digest.

#### Scenario: A readiness-only change is invisible to a version 2 digest

- **WHEN** a version 2 run at `simulated` flips `SRC-1` from `evidence_ready`
  to `reference_only` in both the Markdown table and `sources.json`
- **THEN** `bsim digest` is byte-identical

#### Scenario: A mixed-case header is the same header

- **WHEN** the Sources table header says `Readiness` or `READINESS`
- **THEN** a readiness-only flip still leaves the version 2 digest unchanged

#### Scenario: A content change still moves a version 2 digest

- **WHEN** a version 2 run changes a source locator or a Basis value after
  freeze
- **THEN** the digest changes and the structure gate fails

#### Scenario: Version 1 keeps the legacy digest

- **WHEN** a state has `basis_digest_version: 1` or no field
- **THEN** the legacy positional rule is used and its digest is unchanged

#### Scenario: The ledger changes after freeze

- **WHEN** a v2 run at `simulated` changes `basis/sources.json`
- **THEN** the structure gate fails the Basis digest check

#### Scenario: A legacy run keeps the old digest

- **WHEN** a run has no `basis/sources.json`
- **THEN** the digest is computed from `BASIS.md` and `basis.json` only
