## MODIFIED Requirements

### Requirement: Phases advance only through bsim

A run SHALL advance only along the declared phase graph, and only through
`bsim advance`. Illegal transitions SHALL fail without changing state. An advance that
decided its target from a state snapshot SHALL refuse when the run moved before the write
(another writer committed a phase), leaving the newer state untouched.

#### Scenario: Skip a phase

- **WHEN** a run at `intake` requests `simulated`
- **THEN** the command fails and `state.json` is unchanged

#### Scenario: A run that moved while the advance waited

- **WHEN** an advance read `framed`, parked on the case lock, and another writer committed
  `simulated` before the lock was released
- **THEN** the advance fails naming the moved run and writes no phase

### Requirement: A current run's rerun is a material iteration

For a v4+ run at `simulated|reviewed|validated`, `bsim rerun` SHALL move `assessment/`,
`candidates/`, `pev/`, `panel/`, `work/`, `scenarios/`, and `deliverables/` to
`history/iter-<old>/`, restore the templates, increment `iteration`, return to `basis`,
and clear `basis_digest`, `active_candidate`, `active_decision`, and the comparison round.
It SHALL keep `input/`, `basis/`, and the record, and SHALL NOT write a second state store.

#### Scenario: A rerun after simulation

- **WHEN** a v4+ run at `simulated` reruns
- **THEN** the phase is `basis`, the iteration is incremented, and the old evidence is under `history/iter-<old>/`

#### Scenario: A fresh comparison round

- **WHEN** a run with a confirmed comparison set and `comparison_round: 1` reruns
- **THEN** the new iteration starts at round 0 and the old set does not arm the candidate route

### Requirement: PEV follows the active candidate

For a v4+ run, PEV-C SHALL be read per confirmed set member, with append-only history
keyed by candidate, PLAN digest, round, iteration, and verdict. H2 SHALL wait for a
current-round pass on every member. A PLAN revision SHALL invalidate that member's pass and
require an H1 set answer confirming unchanged membership. A single selection SHALL NOT
replace a confirmed set. Each candidate gets one attempt plus two retries; after both fail
the run stays blocked with no disposition, H2, or FINAL.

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
