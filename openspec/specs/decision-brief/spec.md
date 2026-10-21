# decision-brief Specification

## Purpose

Define the sole terminal deliverable and its provenance.

## Requirements

### Requirement: FINAL is the sole terminal deliverable

A closed run SHALL contain exactly one `deliverables/FINAL.md` with the sections
one-minute summary, decision question, BP basis, scenario table, key judgments,
expert panel, red team, risks and triggers, 90-day actions, evidence map, human
decision record, and open gaps. Non-terminal runs SHALL NOT contain FINAL.

#### Scenario: FINAL exists before closure

- **WHEN** `deliverables/FINAL.md` exists while the phase is not `closed`
- **THEN** the structure gate fails

### Requirement: FINAL cites evidence and a human decision

Every material claim in FINAL SHALL cite a `B-*`, a `D-*`, or a named evidence
file. FINAL SHALL record the human decision row and SHALL disclose every open
gap that qualifies the conclusion.

#### Scenario: A claim has no source

- **WHEN** a material FINAL claim has no B-*, D-*, or evidence reference
- **THEN** the final gate fails
