## ADDED Requirements

### Requirement: A PEV iteration always names its next step

Every `pev/<lane>/iter-<n>/DISPOSITION.md` SHALL carry a non-empty `## Next` section, whether or not it contains a disposition table and whether or not the validation surfaced findings. A non-pass `validation_verdict` SHALL name `repair`, `escalate`, `block`, or `human_review` in `## Next`.

#### Scenario: A failed lane without a disposition table

- **WHEN** `VALIDATE.md` records `validation_verdict: fail`, its `Findings` table is empty, and `DISPOSITION.md` has no disposition table and no `## Next`
- **THEN** the PEV gate fails naming the missing `## Next`

#### Scenario: A compliant iteration

- **WHEN** the iteration carries a disposition table and a `## Next` naming `repair`
- **THEN** the PEV gate keeps its previous verdict
