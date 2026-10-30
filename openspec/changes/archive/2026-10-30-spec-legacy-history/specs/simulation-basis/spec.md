## MODIFIED Requirements

### Requirement: Captured research is a reference-only source until accepted

A captured research result SHALL enter `basis/sources.json` as a `SRC-*` with `kind:url`, `readiness:reference_only`, `sensitivity:public`, and the response hash. It SHALL become `evidence_ready` only through a human-reviewed `bsim research accept` with a `DEC-*` reviewer. The source ledger gate SHALL apply the normal field/values rules.

#### Scenario: A captured source

- **WHEN** `bsim research record` captures a URL
- **THEN** the source ledger gains a reference-only `SRC-*`

#### Scenario: An accepted source

- **WHEN** a human accepts the source with a DEC reviewer
- **THEN** it becomes evidence_ready and can support a settled D-ID

#### Scenario: A raw result is not evidence

- **WHEN** a D-ID cites a reference-only research source as settled
- **THEN** the assessment gate fails (assessment)
