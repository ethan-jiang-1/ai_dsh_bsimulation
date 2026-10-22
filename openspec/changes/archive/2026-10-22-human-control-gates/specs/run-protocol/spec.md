## ADDED Requirements

### Requirement: H0 writes a confirmed frame

A v3+ run SHALL write `frame/GOAL.md` with objective, intended outcome, success measures (`SM-*`), fixed constraints (`FC-*`), decision preferences (`DP-*`), decision owner, non-goals, and risk posture. `advance --to framed` SHALL require a `frame_run` row at `intake` whose latest option is `confirm` and a frame with no placeholder value.

#### Scenario: A confirmed frame

- **WHEN** the frame is filled and `frame_run confirm` is recorded at intake
- **THEN** `bsim advance --to framed` passes the `frame` gate

#### Scenario: No frame decision

- **WHEN** the frame is filled but no `frame_run` row exists
- **THEN** `advance --to framed` fails naming the missing decision and state is unchanged

#### Scenario: A placeholder frame

- **WHEN** a required frame field is empty or still a `<...>` placeholder
- **THEN** the `frame` gate fails naming the section or row

### Requirement: The Basis is authorized before simulation

A v3+ run SHALL record `basis_authorize` at `basis` with option `approve` and a note `basis_digest=<64-hex>` equal to the current `basisDigest`. `advance --to simulated` SHALL refuse a missing row, a non-approve option, or a stale digest.

#### Scenario: A matching authorization

- **WHEN** `basis_authorize approve` carries the current digest
- **THEN** `advance --to simulated` passes the `authorize` gate

#### Scenario: A stale digest

- **WHEN** the Basis or source ledger changes after the authorization
- **THEN** `advance --to simulated` fails naming the expected and actual digest

#### Scenario: No authorization

- **WHEN** the run is at `basis` with no `basis_authorize` row
- **THEN** `advance --to simulated` fails and state is unchanged

### Requirement: The review route is a human decision

A v3+ run SHALL record `review_route` at `reviewed` with an option in `finalize`, `candidates`, `stop`. A close SHALL require a non-`stop` route; `candidates` SHALL be allowed only for `decision_review`. `stop` SHALL leave the run at `reviewed`. A missing route SHALL fail `closed` and `candidates`.

#### Scenario: Finalize then close

- **WHEN** `review_route finalize` is recorded at reviewed and the run closes
- **THEN** the `review` gate passes

#### Scenario: Stop

- **WHEN** the latest route is `stop`
- **THEN** `advance` refuses and the run stays at `reviewed`

#### Scenario: Candidates on a quick review

- **WHEN** a `quick_review` requests `candidates`
- **THEN** the advance fails; only `decision_review` may enter candidates

### Requirement: Decision options are finite and phase-bound

`frame_run`, `basis_authorize`, and `review_route` SHALL accept only their declared options and only at their declared phase. An unknown option or a wrong phase SHALL fail without writing a row. `--digest` SHALL be valid only for `basis_authorize` with `approve`.

#### Scenario: An unknown option

- **WHEN** `frame_run --option maybe` runs
- **THEN** it exits non-zero and appends no row

#### Scenario: A wrong phase

- **WHEN** `basis_authorize` runs at `intake`
- **THEN** it fails and appends no row

#### Scenario: A digest on the wrong type

- **WHEN** `review_route finalize --digest <hex>` runs
- **THEN** it fails and appends no row
