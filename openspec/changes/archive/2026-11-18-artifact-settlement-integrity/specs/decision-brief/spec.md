## MODIFIED Requirements

### Requirement: FINAL cites evidence and a human decision

Every material claim SHALL cite a `B-*`, `D-*`, or a named file. FINAL SHALL record a real
`DEC-*` in `## Human decision record`, disclose open gaps, and carry a non-empty
`## Evidence map`. The final gate SHALL require a `candidate_disposition` row, an
evidence-map reference, a `DEC-*` that exists in the ledger, and a non-empty `## Open gaps`.
The human record SHALL cite the H2 decision itself. Line-level citation quality stays
human review.

#### Scenario: A claim has no source

- **WHEN** FINAL's `## Evidence map` section has no reference row
- **THEN** the final gate fails naming the evidence map

#### Scenario: No H2 decision

- **WHEN** FINAL exists and `decisions/DECISIONS.md` has no
  `candidate_disposition` row
- **THEN** the final gate fails naming the missing disposition

#### Scenario: A populated map with an uncited claim

- **WHEN** the evidence map lists sources but a material claim lacks an inline
  reference
- **THEN** the H1 or H2 reviewer rejects the brief; the gate does not

#### Scenario: Human row cites no real decision

- **WHEN** `## Human decision record` has no `DEC-*` or names an id absent from
  the decision ledger
- **THEN** the final gate fails naming the human record

#### Scenario: Human row cites another decision

- **WHEN** `## Human decision record` names an existing `DEC-*` that is not the H2
  `candidate_disposition` row
- **THEN** the final gate fails naming the H2 decision

#### Scenario: Open gaps is empty

- **WHEN** the top-line outcome is removed and the same line appears under `## Open gaps`
- **THEN** the final gate fails naming the missing outcome

### Requirement: FINAL carries a source map and settled judgments

For a v5+ run, `## Evidence map` SHALL be a `claim | basis | judgment | decision | evidence`
table with at least one row and a non-empty claim. Every `D-*` in the source map and in
`## Key judgments` SHALL be known and accepted/revised; every `DEC-*` SHALL exist, every
`B-*` SHALL resolve in `basis/basis.json`, every `SRC-*` in `basis/sources.json`, and every
named evidence file SHALL exist.

#### Scenario: An unknown judgment

- **WHEN** FINAL cites `D-999` in key judgments
- **THEN** the final gate fails

#### Scenario: A rejected judgment

- **WHEN** FINAL cites a `rejected` D-ID in the source map
- **THEN** the final gate fails

#### Scenario: FINAL at reviewed

- **WHEN** the run is at `reviewed`, H2 is recorded, and FINAL has the sections and source map
- **THEN** the final gate passes

#### Scenario: An unresolved basis or evidence reference

- **WHEN** a source-map row cites a `B-*` absent from `basis/basis.json`, or names an
  evidence file that does not exist in the case
- **THEN** the final gate fails naming the row and the reference
