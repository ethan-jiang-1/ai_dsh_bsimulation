## MODIFIED Requirements

### Requirement: PEV gate requires a passing verdict

`bsim check --gate pev` SHALL fail unless every applicable lane has a newest numeric-suffix iteration whose `VALIDATE.md` records `validation_verdict: pass`. For a `decision_review` candidate route, it SHALL inspect PEV-C history for every member of the H1-confirmed comparison set, not only `state.active_candidate`. Each current PLAN revision SHALL be bound to the current comparison-round id and PLAN digest; a missing/stale row, a failed current revision, or an incomplete set SHALL fail the gate with candidate id, revision, round, and iteration. A failure SHALL prevent advancement, H2 disposition, and FINAL creation. Retry exhaustion SHALL keep the run blocked and refuse H2/FINAL. A critical guard marked unsatisfied or lacking its required verifiable evidence SHALL also fail any gate that would authorize adoption or controlled progression.

#### Scenario: One candidate lacks a passing current-round result

- **WHEN** a two-candidate set has a current-round pass for one candidate and no verdict for the other
- **THEN** `bsim check --gate pev` fails naming the missing candidate and `bsim advance` does not proceed

#### Scenario: A non-active candidate fails

- **WHEN** one member of the confirmed set records a current PLAN revision PEV-C failure while another member passes
- **THEN** the gate fails for the failed member even if a different candidate was validated earlier

#### Scenario: A stale PLAN digest is presented

- **WHEN** a PEV-C history row names a PLAN digest or revision different from the current candidate PLAN
- **THEN** the gate fails naming the candidate and both identities

#### Scenario: A later failure after an earlier pass

- **WHEN** a candidate has an earlier PEV-C pass and a newer numeric iteration for the same current PLAN revision fails
- **THEN** the newest iteration fails the gate

#### Scenario: H2 attempted while a critical guard is unsatisfied

- **WHEN** H2 requests adoption or controlled progression while a critical guard is unverified or unsatisfied
- **THEN** the gate fails and `state.json` remains unchanged

#### Scenario: Failed PEV validation

- **WHEN** the newest candidate PEV-C iteration records `validation_verdict: fail`
- **THEN** `bsim check --gate pev` fails and advancement does not proceed

#### Scenario: A later failing iteration

- **WHEN** `iter-2` records `pass` and `iter-10` records `fail`
- **THEN** the gate fails on `iter-10`

#### Scenario: Candidate lane missing

- **WHEN** an H1-confirmed candidate has a PEV-A lane but no PEV-C history
- **THEN** the PEV gate fails naming that missing candidate lane

#### Scenario: A retry-exhausted route

- **WHEN** a candidate has the initial failure and two failed retry iterations
- **THEN** the run remains blocked, H2 and FINAL fail closed, and the complete failure history is retained

#### Scenario: Non-candidate run

- **WHEN** `bsim check --gate pev` runs on a `quick_review` or another run type without candidate PEV-C applicability
- **THEN** it reports the candidate lane as not applicable and retains the run's existing PEV-A contract