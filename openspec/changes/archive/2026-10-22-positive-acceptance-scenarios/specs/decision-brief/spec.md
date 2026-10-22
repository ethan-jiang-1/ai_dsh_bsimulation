## MODIFIED Requirements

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
