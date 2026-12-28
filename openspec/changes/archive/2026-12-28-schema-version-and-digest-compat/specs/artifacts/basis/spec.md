## MODIFIED Requirements

### Requirement: The Basis digest covers the source ledger

When `basis/sources.json` exists, `basis_digest` SHALL cover `BASIS.md`, `basis.json`, and `basis/sources.json` via append-only versions: `v1` blanks readiness positionally with insertion-order JSON; `v2` blanks readiness by header name with insertion-order JSON; `v3` (new-run default) blanks readiness by header name with key-sorted JSON. Readiness flips keep `v2`/`v3` stable; post-freeze content changes fail `structure`.

#### Scenario: Readiness-only flip keeps version-2 digest stable while content changes fail freeze

- **WHEN** a `basis_digest_version: 2` run flips `SRC-1` readiness (even with mixed-case `Readiness` header) versus changing a source locator or Basis value after freeze
- **THEN** the readiness flip keeps `bsim digest` byte-identical, while any post-freeze content change fails the structure gate

#### Scenario: Append-only digest v2 preserves insertion order while v3 ignores key order

- **WHEN** `basis/sources.json` reorders object keys on a `basis_digest_version: 2` historical case versus a `basis_digest_version: 3` case (the default for new runs)
- **THEN** `v2` matches the pre-change insertion-order digest (sensitive to key reordering), while `v3` stays byte-identical across key reordering
