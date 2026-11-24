## ADDED Requirements

### Requirement: SRC-1 is the BP whose fingerprint the run froze

For a versioned run, `basis/sources.json` SHALL contain `SRC-1` with `kind: bp` and a `sha256` equal to the run's `state.bp_sha256`. A missing `SRC-1`, a non-`bp` kind, or a drifted fingerprint SHALL fail the sources gate naming `SRC-1` and `bp_sha256`.

#### Scenario: A drifted BP fingerprint

- **WHEN** both views carry an `SRC-1` whose sha256 differs from `state.bp_sha256`
- **THEN** the sources gate fails and names the BP binding

#### Scenario: The BP renumbered away

- **WHEN** the ledger is renumbered so the BP is `SRC-2` and the two views agree
- **THEN** the sources gate fails because `SRC-1` is missing

### Requirement: Both source views declare the same closed values

The `## Sources` table and `basis/sources.json` SHALL validate `kind`, `readiness`, `sensitivity`, and the `sha256` shape with one predicate, and a `secret` source SHALL fail from either view. A value the JSON view rejects SHALL be rejected on the Markdown view.

#### Scenario: An unknown kind in the Markdown view

- **WHEN** `BASIS.md ## Sources` writes `nonsense_kind` while the JSON stays `bp`
- **THEN** the sources gate fails naming the row and the value

#### Scenario: A secret claim in the Markdown view

- **WHEN** the Markdown row claims `sensitivity: secret`
- **THEN** the sources gate fails as it does for the JSON ledger
