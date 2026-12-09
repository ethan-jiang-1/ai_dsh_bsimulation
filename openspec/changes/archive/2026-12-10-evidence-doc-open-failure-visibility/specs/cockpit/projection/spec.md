# Spec Delta

## ADDED Requirements

### Requirement: Projection separates unreadable artifacts from content-gate errors

`/bizsim/projection` SHALL report `readErrors` as the subset of `errors` caused by an
artifact that could not be read, while `errors` SHALL remain the union of read
failures and content/gate complaints. A projection whose only problem is a content
gate SHALL report an empty `readErrors`, so a view can name the failure truthfully.

#### Scenario: A gate-only projection reports no read failure

- **WHEN** a case's `human/FEEDBACK.md` fails G12 (a table without a delimiter row)
  and every evidence artifact is readable
- **THEN** `errors` names the gate line and `readErrors` is empty

#### Scenario: An unreadable artifact lands in readErrors

- **WHEN** `deliverables/FINAL.md` or an evidence document cannot be read
- **THEN** the same line appears in both `errors` and `readErrors`
