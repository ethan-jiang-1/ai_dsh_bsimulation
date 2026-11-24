## ADDED Requirements

### Requirement: A machine fact precedes the user note in a decision row

When `appendDecision` records both a user note and machine facts (the `basis_digest`, `candidate_drafting`), the facts SHALL appear before the note, so a reader that takes the first `key=value` match reads the fact.

#### Scenario: A note that repeats the digest

- **WHEN** a `basis_authorize` row is recorded with a digest and a note carrying another `basis_digest=`
- **THEN** the authorize gate judges the recorded digest, not the note
