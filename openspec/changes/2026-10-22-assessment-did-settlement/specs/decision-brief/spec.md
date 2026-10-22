## ADDED Requirements

### Requirement: FINAL outcome matches the disposition

For a v5+ run, FINAL SHALL carry `- outcome_kind: adopted | revised | alternative | rejected` derived from the latest `candidate_disposition` (`adopt|revise|alternative|reject`). A missing or mismatched outcome SHALL fail the final gate; a `reject` SHALL NOT produce `adopted`.

#### Scenario: A reject outcome

- **WHEN** the latest disposition is `reject` and FINAL says `outcome_kind: adopted`
- **THEN** the final gate fails

#### Scenario: A matching outcome

- **WHEN** the latest disposition is `adopt` and FINAL says `adopted`
- **THEN** the outcome check passes

### Requirement: FINAL carries a source map and settled judgments

For a v5+ run, `## Evidence map` SHALL be a `claim | basis | judgment | decision | evidence` table with at least one row and a non-empty claim. Every `D-*` in the source map and in `## Key judgments` SHALL be known and accepted/revised; every `DEC-*` SHALL exist. FINAL SHALL be allowed from `reviewed` once H2 exists, not only at `closed`.

#### Scenario: An unknown judgment

- **WHEN** FINAL cites `D-999` in key judgments
- **THEN** the final gate fails

#### Scenario: A rejected judgment

- **WHEN** FINAL cites a `rejected` D-ID in the source map
- **THEN** the final gate fails

#### Scenario: FINAL at reviewed

- **WHEN** the run is at `reviewed`, H2 is recorded, and FINAL has the sections and source map
- **THEN** the final gate passes
