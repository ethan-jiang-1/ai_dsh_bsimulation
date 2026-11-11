# Spec Delta

## ADDED Requirements

### Requirement: A run has one durable goal

At the first human turn of a governed run, before H0, the Lead SHALL create one
persisted goal whose objective names the run's published completion and the
HITL contract. The goal SHALL span the run's turns; a phase goal created after
H0/H1/H2 SHALL NOT be the design. A session resume or fork leaves the goal
disarmed until the human asks to continue.

#### Scenario: The first human turn creates the goal

- **WHEN** a run starts from a human request
- **THEN** the Lead creates one goal before the H0 question and the log records
  a `goal/change` create

#### Scenario: A phase goal is not the design

- **WHEN** H1 is answered and the run enters the candidate phase
- **THEN** the run continues under the existing goal; no new phase goal is
  created from a tool result

#### Scenario: A resumed session is disarmed

- **WHEN** the session is resumed or forked
- **THEN** the goal is not armed; a human "continue" re-arms it with
  `update_goal resume`

### Requirement: The run goal yields at every human checkpoint

A goal round SHALL NOT advance the phase, write `state.json`, or record a
human decision while an H0/H1/H2 Ask is pending. The goal SHALL complete only
after `bsim publish`/close, and SHALL be blocked only for a concrete hard stop;
a blocked goal is resumed by a human turn.

#### Scenario: A pending checkpoint does not authorize an advance

- **WHEN** a goal round runs while an H0/H1/H2 Ask is pending
- **THEN** the Lead does not advance the phase or write state, and the goal
  remains active or is blocked after the same condition persists

#### Scenario: Publish completes the goal

- **WHEN** `bsim publish` and the final gate succeed
- **THEN** the Lead marks the goal complete

#### Scenario: A hard stop blocks the goal

- **WHEN** a concrete hard stop prevents completion
- **THEN** the Lead marks the goal blocked with the concrete condition and the
  human can resume it

#### Scenario: A human decision is not operator-owned

- **WHEN** the goal round records an H0/H1/H2 decision
- **THEN** the decision uses the human owner, not an operator substitute
