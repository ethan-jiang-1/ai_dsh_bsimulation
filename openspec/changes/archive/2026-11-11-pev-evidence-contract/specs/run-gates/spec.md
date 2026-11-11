# Spec Delta

## MODIFIED Requirements

### Requirement: PEV gate requires a passing verdict

`bsim check --gate pev` SHALL fail unless every applicable lane's newest numeric iteration records `validation_verdict: pass`. On a candidate route it SHALL require that pass for every member of the confirmed comparison set, bound to the member's current PLAN digest and comparison round. A failure SHALL name candidate, round, and iteration, and SHALL block advancement, H2, and FINAL. An unsatisfied critical guard SHALL block adoption.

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

## ADDED Requirements

### Requirement: PEV pass requires hook coverage

A PEV PASS SHALL require a non-empty PLAN `## Hooks` table with unique
`hook_id` rows and a VALIDATE `## Hook results` row with a pass result and
non-empty evidence for every hook. It SHALL fail on an extra or missing hook
result, a fail result under a `pass` verdict, or a CRITICAL finding under a
`pass` verdict.

#### Scenario: An empty hook table fails

- **WHEN** a PLAN has no hook rows and VALIDATE says pass
- **THEN** the PEV gate fails naming the missing hook coverage

#### Scenario: A missing hook result fails

- **WHEN** a PLAN names H-001 and H-002 while VALIDATE has only H-001
- **THEN** the PEV gate fails naming the missing H-002

#### Scenario: A failing hook cannot pass

- **WHEN** VALIDATE records a fail hook result, a CRITICAL finding, or no evidence for a hook while the verdict is pass
- **THEN** the PEV gate fails naming the inconsistent evidence

### Requirement: PEV pass requires disposition, identity, and attempt cap

A PEV PASS SHALL require a disposition and reason for every VALIDATE finding, a
`validated_by`, and at most three numeric iterations. A readable child-session
home SHALL require a `validator` child for the run; an unavailable home SHALL
be reported as unavailable, not a pass. A non-pass SHALL name a
repair/escalate/block next step.

#### Scenario: A fourth attempt fails

- **WHEN** a lane has iter-1, iter-2, iter-3, and iter-4
- **THEN** the PEV gate fails naming the attempt cap

#### Scenario: A validator child is required when readable

- **WHEN** a DSH home is readable and the linked run has no `validator` child session
- **THEN** the PEV gate fails naming the missing validator child

#### Scenario: An unavailable home is not a pass

- **WHEN** DSH_HOME is unset or the child logs cannot be read
- **THEN** the PEV gate reports validator evidence unavailable, not a pass

#### Scenario: A finding without a disposition fails

- **WHEN** VALIDATE records F-001 and the DISPOSITION table has no F-001 row
- **THEN** the PEV gate fails naming the undisposed finding
