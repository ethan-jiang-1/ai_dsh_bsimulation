## MODIFIED Requirements

### Requirement: Candidate decisions are finite and name a real candidate

`candidate_selection` at `reviewed` SHALL record the complete H1-confirmed candidate set for a `decision_review`, with one to three distinct existing candidate ids and stable membership. The recorded set SHALL retain baseline/no-action separately from the user-candidate limit. It SHALL reject missing, duplicate, unknown, silently added, removed, or replaced members. A candidate-route disposition SHALL be accepted only at `validated` after the aggregate PEV gate passes and SHALL identify a member of the confirmed set. A no-candidate `finalize` disposition SHALL be accepted at `reviewed` with candidate `none`. Invalid phase, missing member, or out-of-set candidate SHALL fail without appending a row.

#### Scenario: A complete H1 set

- **WHEN** the user confirms route `candidates` and a set of two existing candidate ids
- **THEN** one H1 answer records the complete set and its answer provenance

#### Scenario: Candidate cap

- **WHEN** the H1 answer contains four user candidates
- **THEN** it fails without truncating or recording a partial set

#### Scenario: Duplicate or unknown member

- **WHEN** the H1 answer repeats a candidate id or names a missing candidate directory
- **THEN** it fails without writing a comparison-set row

#### Scenario: A retry changes membership

- **WHEN** a failed candidate PLAN has been revised and the retry H1 answer omits, replaces, or adds a member
- **THEN** the answer is rejected and the recorded comparison set remains unchanged

#### Scenario: An unknown option

- **WHEN** `candidate_selection --option maybe` runs
- **THEN** it fails and appends no row

#### Scenario: A missing candidate

- **WHEN** a candidate-selection answer names an id with no candidate directory
- **THEN** it fails and appends no row

#### Scenario: A non-active disposition

- **WHEN** an H2 disposition names a candidate outside the H1-confirmed set
- **THEN** it fails and appends no row

#### Scenario: A candidate disposition before validation

- **WHEN** a candidate route attempts `candidate_disposition` at `reviewed`
- **THEN** the command fails without appending a row

#### Scenario: A no-candidate disposition after H1 finalize

- **WHEN** a `decision_review` has `review_route finalize`, no active candidate, and records `candidate_disposition adopt` at `reviewed`
- **THEN** the row records candidate `none` and is valid for the no-candidate H2 path

#### Scenario: A quick review disposition

- **WHEN** a `quick_review` records `candidate_disposition adopt` with no candidate
- **THEN** the row records `none` and the final gate accepts it

### Requirement: PEV follows the active candidate

For a v4+ `decision_review`, every H1-confirmed comparison-set member SHALL have an append-only PEV-C history bound to its candidate id, PLAN revision/digest, comparison round, and numeric PEV iteration in the case bundle. H2 SHALL be unavailable until the full confirmed set has been compared and every member's current PLAN revision has a passing PEV-C in the current comparison round. A PLAN revision SHALL invalidate that candidate's prior pass and require a new H1 answer confirming unchanged membership, followed by re-comparison and PEV-C for the full set. Each candidate SHALL allow at most two owner-revision retries after its initial failure. After the initial attempt and both retries fail, the run SHALL remain at its current phase with `status: blocked`, preserve the complete set/history, and reject candidate disposition, H2, and FINAL; human review or a new case is required. Retry count SHALL be derivable from this history or persisted consistently; no second state authority is permitted.

#### Scenario: One candidate remains unvalidated

- **WHEN** one member of a two-candidate set has passed current-round PEV-C and the other has no current-round verdict
- **THEN** the candidate set is not validated and H2 is rejected

#### Scenario: A failed PLAN is revised

- **WHEN** a candidate's current PLAN fails PEV-C and its owner records a new revision
- **THEN** the run becomes blocked pending a new H1 answer that reconfirms the exact set before another comparison round can start

#### Scenario: A revised PLAN is not re-compared

- **WHEN** the comparison snapshot names an older PLAN revision than a set member's current PLAN
- **THEN** no PEV-C for that round can satisfy H2

#### Scenario: Full set passes

- **WHEN** every confirmed candidate's current PLAN revision has a passing PEV-C in the latest comparison round
- **THEN** the candidate set may advance to H2

#### Scenario: An unselected failing lane

- **WHEN** a candidate directory outside the H1-confirmed comparison set has a failing PEV-C lane
- **THEN** it is not applicable to this set and SHALL NOT supersede or satisfy any confirmed member's PEV-C requirement

#### Scenario: No active candidate

- **WHEN** a run at `candidates` requests a PEV-C check without selecting a member of the confirmed comparison set for the next attempt
- **THEN** the PEV gate fails naming the missing target attempt

#### Scenario: A changed candidate plan after PEV-C

- **WHEN** a candidate PLAN digest differs from the digest named by its latest PEV-C pass
- **THEN** that pass is stale and cannot satisfy H2

#### Scenario: First retry remains available

- **WHEN** a candidate's initial PEV-C fails
- **THEN** one owner revision and unchanged-set H1 reconfirmation may start retry one

#### Scenario: Second retry remains available

- **WHEN** a candidate's first retry fails
- **THEN** one more owner revision and unchanged-set H1 reconfirmation may start retry two

#### Scenario: Retry cap exhausted

- **WHEN** a candidate's initial PEV-C attempt and both allowed retries have failed
- **THEN** status remains `blocked`, the current phase and complete failure history are retained, and no candidate disposition/H2/FINAL can be recorded in this run

#### Scenario: Failure is not removed from the set

- **WHEN** an H1 retry answer attempts to drop or replace the failed candidate
- **THEN** the answer is rejected and the full set remains in the run history