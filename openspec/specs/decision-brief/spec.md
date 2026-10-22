# decision-brief Specification

## Purpose

Define the sole terminal deliverable and its provenance.

## Requirements

### Requirement: FINAL is the sole terminal deliverable

A `closed` run SHALL contain exactly one `deliverables/FINAL.md` with the
sections one-minute summary, decision question, BP basis, scenario table, key
judgments, expert panel, red team, risks and triggers, 90-day actions, evidence
map, human decision record, and open gaps. A run SHALL NOT contain FINAL before
the H2 candidate-disposition decision is recorded. FINAL SHALL be allowed at
`reviewed`, `validated`, and `closed`, so the brief can follow H1.

#### Scenario: FINAL exists before closure

- **WHEN** `deliverables/FINAL.md` exists and no `candidate_disposition` row is
  recorded, or the phase is earlier than `reviewed`
- **THEN** the structure gate fails

#### Scenario: FINAL exists after H2

- **WHEN** a run at `reviewed`, `validated`, or `closed` records a
  `candidate_disposition` decision and contains `deliverables/FINAL.md`
- **THEN** the structure gate passes

### Requirement: FINAL cites evidence and a human decision

Every material claim in FINAL SHALL cite a `B-*`, a `D-*`, or a named evidence
file. FINAL SHALL record the human decision row and SHALL disclose every open
gap that qualifies the conclusion. The final gate SHALL require a
`candidate_disposition` decision row, not merely any decision row.

#### Scenario: A claim has no source

- **WHEN** a material FINAL claim has no B-*, D-*, or evidence reference
- **THEN** the final gate fails

#### Scenario: No H2 decision

- **WHEN** FINAL exists and `decisions/DECISIONS.md` has no
  `candidate_disposition` row
- **THEN** the final gate fails naming the missing disposition
