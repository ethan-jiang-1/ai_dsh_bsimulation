## MODIFIED Requirements

### Requirement: FINAL cites evidence and a human decision

Every material claim in FINAL SHALL cite a `B-*`, a `D-*`, or a named evidence
file. FINAL SHALL record the human decision row, disclose every open gap, and
carry a non-empty `## Evidence map`. The final gate SHALL require a
`candidate_disposition` row and an evidence map with at least one reference. It
SHALL also require a `DEC-*` reference in `## Human decision record` that exists
in `decisions/DECISIONS.md`, and a non-empty `## Open gaps` body. Line-level
citation quality SHALL stay a human review point.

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

#### Scenario: Open gaps is empty

- **WHEN** the `## Open gaps` body is empty
- **THEN** the final gate fails naming the open-gaps section
