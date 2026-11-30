# artifacts/assessment Specification

## Purpose

Define the `D-*` judgment register (`assessment/ASSESSMENT.md`) and settlement rules ensuring drafts and rejected judgments cannot support settled conclusions. Excludes final brief rendering (`artifacts/decision-brief`).

## Requirements

### Requirement: D-ID rows declare settlement

Every `D-*` row SHALL carry `id`, `claim`, `basis_refs`, `evidence_refs`, `confidence`, `impact`, `status`, `reviewer`, and `plan_effect`. `status` SHALL be `draft`, `accepted`, `revised`, or `rejected`. An `accepted` or `revised` row SHALL name an existing `DEC-*` or `human:<name>`; a `draft` row MAY name `lead` or `none`.

#### Scenario: Valid settled row passes while missing field or fake reviewer fails

- **WHEN** a `D-*` row is `accepted` with a `human:founder` or existing `DEC-*` reviewer versus missing `plan_effect` or naming `lead` / unknown `DEC-999`
- **THEN** the valid settled row passes and any missing field or unauthorized reviewer fails the assessment gate naming the row

### Requirement: Only settled D-IDs support a conclusion

Every `accepted` or `revised` `D-*` row SHALL cite at least one `SRC-*` resolving in `basis/sources.json` with `readiness: evidence_ready`. Every `D-*` cited in `## Core conclusion` SHALL exist and have status `accepted` or `revised`; citing a `draft`, `rejected`, or unknown `D-*`, or a `reference_only` source, SHALL fail the assessment gate.

#### Scenario: Draft conclusion citation or reference-only source fails the gate

- **WHEN** `## Core conclusion` cites a `draft` `D-*` or an `accepted` `D-*` cites only free-text or a `reference_only` `SRC-*`
- **THEN** the assessment gate fails naming the offending D-ID or source
