# Spec Delta — decision-brief

## MODIFIED Requirements

### Requirement: FINAL outcome matches the disposition

For a v5+ run, FINAL SHALL carry `- outcome_kind: adopted | revised | alternative | rejected` derived from the latest `candidate_disposition` (`adopt|revise|alternative|reject`). The line SHALL be in the document's top identity block, before the first `##` section; a section-body line SHALL NOT satisfy it. A missing or mismatched outcome SHALL fail the final gate; a `reject` SHALL NOT produce `adopted`.

#### Scenario: A reject outcome

- **WHEN** the latest disposition is `reject` and FINAL says `outcome_kind: adopted`
- **THEN** the final gate fails

#### Scenario: A matching outcome

- **WHEN** the latest disposition is `adopt` and FINAL says `adopted` in the top block
- **THEN** the outcome check passes

#### Scenario: A section-body outcome

- **WHEN** the top-line outcome is removed and the same line appears under `## Open gaps`
- **THEN** the final gate fails naming the missing outcome
