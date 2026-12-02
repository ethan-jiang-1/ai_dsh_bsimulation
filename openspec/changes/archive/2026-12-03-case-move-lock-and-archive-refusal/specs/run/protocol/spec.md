## MODIFIED Requirements

### Requirement: A case move joins the writer lock

An operation that moves or removes a case bundle (`archive`, `restore`, and `purge`) SHALL hold the writer lock via `withCaseMove`, wait within the lock budget, and remove any carried `.bsim.lock` in `finally` on every exit path. Late writes against an archived path SHALL fail with a readable `.archive` refusal rather than bare `ENOENT` and SHALL NEVER recreate a ghost case directory.

#### Scenario: Archive waits for a live writer and carries no lock

- **WHEN** `bsim archive` runs while another process holds the case's writer lock, or the case carries a dead lock token
- **THEN** the archive waits for the live holder and moves the case after it releases, reclaims a dead token and moves immediately, and the archived bundle contains no `.bsim.lock`

#### Scenario: Restore and purge wait for a live writer, exception exits clean carried locks, and late writes refuse without ghost directories

- **WHEN** `bsim restore` or `bsim purge` contends with a live lock, a post-rename archive step throws, or a late writer targets an archived case path
- **THEN** `restore` and `purge` wait or fail closed, exception exits leave no `.bsim.lock` in the moved bundle, late writers emit a readable `.archive` refusal, and no ghost directory is recreated to block `bsim restore`
