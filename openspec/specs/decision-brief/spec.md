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

#### Scenario: A complete FINAL passes the final gate

- **WHEN** FINAL has every required section, no `TBD` or `TODO`, and the ledger
  holds a `candidate_disposition` row
- **THEN** `bsim check --gate final` passes and the run may advance to `closed`

### Requirement: FINAL cites evidence and a human decision

Every material claim SHALL cite a `B-*`, `D-*`, or a named file. FINAL SHALL
record a real `DEC-*` in `## Human decision record`, disclose open gaps, and
carry a non-empty `## Evidence map`. The final gate SHALL require a
`candidate_disposition` row, an evidence-map reference, a `DEC-*` that exists in
the ledger, and a non-empty `## Open gaps`. Line-level citation quality stays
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

#### Scenario: Open gaps is empty

- **WHEN** the `## Open gaps` body is empty
- **THEN** the final gate fails naming the open-gaps section
