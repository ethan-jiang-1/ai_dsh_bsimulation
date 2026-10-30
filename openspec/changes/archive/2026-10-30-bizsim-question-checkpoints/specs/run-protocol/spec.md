# Spec Delta

## MODIFIED Requirements

### Requirement: H0 writes a confirmed frame

A v3+ run SHALL write `frame/GOAL.md` with objective, intended outcome, success measures (`SM-*`), fixed constraints (`FC-*`), decision preferences (`DP-*`), decision owner, non-goals, and risk posture. `bsim init` SHALL seed the sole `RUN.md## Decision question` field with the submitted proposed question or a pending placeholder when no question is supplied. The latest `frame_run` row at `intake` SHALL record `confirm`, `revise`, or `stop`; only `confirm` SHALL make the exact RUN question confirmed. Optional candidate-draft authorization SHALL be captured in the same H0 answer and row provenance, default false. `advance --to framed` SHALL require the latest row to be `confirm`, the question to be non-placeholder, and a complete frame.

#### Scenario: A confirmed frame

- **WHEN** a case is initialized with a proposed question and H0 confirms that exact question
- **THEN** `RUN.md` retains the question and `advance --to framed` passes the frame gate

#### Scenario: No frame decision

- **WHEN** a case has a complete frame and non-empty question but no `frame_run confirm`
- **THEN** the question remains H0 pending and advancement fails without changing state

#### Scenario: A placeholder frame

- **WHEN** a required frame field is empty or still a `<...>` placeholder
- **THEN** the `frame` gate fails naming the section or row

#### Scenario: Revised question

- **WHEN** H0 records `revise` for the current question
- **THEN** the revised RUN question remains pending until a later explicit `confirm`

#### Scenario: Candidate authorization is optional and auditable

- **WHEN** H0 confirms a frame with candidate-draft authorization explicitly selected
- **THEN** the same H0 answer provenance records that authorization; an omitted or negative value records no authorization

### Requirement: The Basis is authorized before simulation

A v3+ run SHALL record `basis_authorize` at `basis` with option `approve` and a note `basis_digest=<64-hex>` equal to the current `basisDigest`. The root Lead SHALL issue one independent native `ask_user_question` after showing the current Basis digest and material summary. Missing, skipped, or timed-out answers SHALL append no authorization row. `advance --to simulated` SHALL refuse a missing row, a non-approve option, or a stale digest.

#### Scenario: A matching authorization

- **WHEN** the user answers the Basis authorization Ask with approve and the row carries the current digest
- **THEN** `advance --to simulated` passes the `authorize` gate

#### Scenario: A stale digest

- **WHEN** the Basis or source ledger changes after the authorization
- **THEN** `advance --to simulated` fails naming the expected and actual digest

#### Scenario: No authorization

- **WHEN** the run is at `basis` with no `basis_authorize` row
- **THEN** `advance --to simulated` fails and state is unchanged

#### Scenario: A pending authorization answer

- **WHEN** the Basis Ask answer is absent, skipped, or times out
- **THEN** no `basis_authorize` row is appended and advancement remains blocked

### Requirement: H2 disposition is recorded at the review route

`bsim decide --type candidate_disposition` SHALL be accepted only when the run is at `reviewed` or `validated`, and the decision row SHALL record that phase in its `node` column. At any other phase it SHALL fail without appending a row. A `closed` run SHALL reject every new decision and keep its published status. The final and structure gates SHALL accept only a `candidate_disposition` row whose recorded node is `reviewed` or `validated`. For a no-candidate `decision_review` with a recorded `review_route finalize`, H2 SHALL accept all four dispositions: `adopt`, `revise`, `alternative`, and `reject`. The no-candidate H2 answer SHALL be asked separately from the H1 route answer.

#### Scenario: Disposition at intake

- **WHEN** a run at `intake` requests `bsim decide --type candidate_disposition`
- **THEN** the command exits non-zero, appends no row, and a FINAL that would otherwise pass still fails the final gate

#### Scenario: Disposition at the review route

- **WHEN** a run at `reviewed` or `validated` records a `candidate_disposition`
- **THEN** the row's node is that phase and the final gate accepts it

#### Scenario: No-candidate finalize disposition

- **WHEN** a `decision_review` has `review_route finalize`, no active candidate, and the human selects any one of `adopt`, `revise`, `alternative`, or `reject` on the separate H2 card
- **THEN** `bsim decide` records the selected no-candidate disposition at the approved H2 phase

#### Scenario: Decision after publish

- **WHEN** a `closed`, published run requests any `bsim decide`
- **THEN** the command fails and `status` stays `accepted_working_view`
