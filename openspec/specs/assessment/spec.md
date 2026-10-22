# assessment Specification

## Purpose

Define the D-ID register and the settlement rule that keeps drafts and rejected
judgments out of settled conclusions.

## Requirements

### Requirement: D-ID rows declare settlement

For a v5+ run, every D-* row SHALL carry id, claim, basis_refs, evidence_refs, confidence, impact, status, reviewer, and plan_effect. `status` SHALL be `draft`, `accepted`, `revised`, or `rejected`. An accepted/revised row SHALL name a `DEC-*` that exists or `human:<name>`; a draft may name `lead` or `none`.

#### Scenario: A valid settled row

- **WHEN** D-001 is `accepted` with a `human:founder` reviewer and ready evidence
- **THEN** the assessment gate accepts the row

#### Scenario: A missing field

- **WHEN** a D-* row has no reviewer or no plan effect
- **THEN** the assessment gate fails and names the field

#### Scenario: A fake reviewer

- **WHEN** an accepted row names `lead` or an unknown `DEC-999`
- **THEN** the assessment gate fails

### Requirement: Only settled D-IDs support a conclusion

For a v5+ run, an accepted/revised D-ID SHALL cite at least one `SRC-*` that resolves in `basis/sources.json` with `evidence_ready`. Every `D-*` cited in `## Core conclusion` SHALL be known and accepted/revised; a draft, rejected, or unknown citation SHALL fail the gate.

#### Scenario: A draft in the core conclusion

- **WHEN** the core conclusion cites a `draft` D-ID
- **THEN** the assessment gate fails naming the D-ID

#### Scenario: A reference-only source

- **WHEN** an accepted D-ID cites a `reference_only` source
- **THEN** the assessment gate fails naming the source

#### Scenario: No settled evidence

- **WHEN** an accepted D-ID has only free-text evidence and no `SRC-*`
- **THEN** the assessment gate fails
