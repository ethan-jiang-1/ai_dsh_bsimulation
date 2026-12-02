## ADDED Requirements

### Requirement: A case move joins the writer lock

An operation that moves a case bundle (archive) SHALL hold the same exclusive lock its writers use for the whole check-and-rename, SHALL wait for a live holder within the writer lock budget, and SHALL remove the writer lock from the moved bundle so an archived case is never left locked.

#### Scenario: Archive waits for a live writer and carries no lock

- **WHEN** `bsim archive` runs while another process holds the case's writer lock, or the case carries a dead lock token
- **THEN** the archive waits for the live holder and moves the case after it releases, reclaims a dead token and moves immediately, and the archived bundle contains no `.bsim.lock`
