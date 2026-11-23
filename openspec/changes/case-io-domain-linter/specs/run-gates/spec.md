## ADDED Requirements

### Requirement: Repository domain linter enforces case I/O and invariant boundaries via AST

`checks/gates/document-only.mjs` SHALL parse product and test modules via TypeScript's AST rather than whole-file or raw-read allowlists. It SHALL default-deny raw `node:fs` in the case domain while excluding DSH-home and pack-metadata domains, enforce the six domain invariant rules, and reject unreasoned or unused `// bizsim-lint-allow` exemptions.

#### Scenario: Case-domain module bypasses contained I/O

- **WHEN** a case-domain module outside the I/O kernels imports or invokes raw `node:fs` without a valid line-level `bizsim-lint-allow` reason
- **THEN** `checkDocumentOnly` fails naming `no-raw-case-fs` and the file and line

#### Scenario: Unreasoned or stale exemption comment

- **WHEN** a module carries `// bizsim-lint-allow no-raw-case-fs` without a colon and reason, or carries a reasoned exemption on a line with no matching violation
- **THEN** `checkDocumentOnly` fails rejecting the unreasoned or stale exemption

#### Scenario: DSH-home command uses host filesystem

- **WHEN** a DSH-home/deployment module such as `setup.mjs` or `env.mjs` reads `$DSH_HOME` with `node:fs`
- **THEN** `no-raw-case-fs` does not reject it while `no-exists-before-write-toctou` and `no-ambient-default-in-destructive-cli` still apply

#### Scenario: Duplicate exported predicate or hardcoded dev port in tests

- **WHEN** two product modules export the same `is*` or `has*` predicate, or a non-contract test binds port `3132` or `3080` without an exemption
- **THEN** `checkDocumentOnly` fails naming `no-duplicate-exported-predicate` or `no-hardcoded-dev-port-in-tests`
