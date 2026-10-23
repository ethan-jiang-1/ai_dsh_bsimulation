# run-protocol Delta

## ADDED Requirements

### Requirement: The case compass is derived

`CURRENT.md` SHALL be written only by `bsim` and SHALL carry the case question, phase, plain-language status, next action, one entry skill or none, and the FINAL path. Rewriting it from the same state and files SHALL be byte-identical. Machine-only fields (`revision`, `basis_digest`, `session_id`, `updated_at`) SHALL remain in `state.json`, not the compass.

#### Scenario: A fresh case

- **WHEN** a case is initialized and H0 has not run
- **THEN** the compass shows `(H0 pending)`, the `intake` entry skill, and FINAL as not yet
- **AND** a second rewrite is byte-identical

#### Scenario: A simulated case

- **WHEN** the case reaches `simulated`
- **THEN** the compass names `simulate` and its next action names the `synthesize` hand-off

#### Scenario: A published case

- **WHEN** `bsim publish` sets `accepted_working_view`
- **THEN** the compass shows the accepted status and no entry skill

### Requirement: The entry skill resolves from the case state

`bsim` SHALL resolve at most one entry skill from phase, status, `review_route`, `active_candidate`, and `candidate_disposition`. `simulated` SHALL select `simulate`; `reviewed` SHALL select `synthesize` without a route, `deliver` on `finalize`, `candidate` on `candidates` without an active candidate, and `deliver` after PEV-C/H2; `validated` SHALL select `deliver`; `closed` SHALL select `deliver` until `accepted_working_view`; `blocked` and `superseded` SHALL select none.

#### Scenario: A finalize route

- **WHEN** a `reviewed` case has `review_route finalize`
- **THEN** the entry skill is `deliver`

#### Scenario: A candidates route without a candidate

- **WHEN** a `reviewed` case has `review_route candidates` and no `active_candidate`
- **THEN** the entry skill is `candidate`

#### Scenario: A return from validation

- **WHEN** a case returns to `reviewed` with an active candidate and a recorded PEV-C/H2
- **THEN** the entry skill is `deliver`, not `candidate`

#### Scenario: A blocked case

- **WHEN** the case status is `blocked` or `superseded`
- **THEN** the entry skill is none and the next action names the block disposition or handoff

### Requirement: The H0 question is the cover question

`bsim init` SHALL seed `RUN.md` with a pending decision question. H0 SHALL replace it with the exact decision question. `CURRENT.md` and `bsim list` SHALL read `RUN.md` `## Decision question` and SHALL show `(H0 pending)` only while the field is empty or a placeholder.

#### Scenario: Before H0

- **WHEN** a fresh case is listed
- **THEN** its question is `(H0 pending)`

#### Scenario: After H0

- **WHEN** H0 writes the exact question to `RUN.md`
- **THEN** `CURRENT.md` and `bsim list` show that question

### Requirement: The case entry is bounded

The case `AGENTS.md` SHALL be a router of at most 60 lines and 500 words and SHALL point to `CURRENT.md` and `reference/`. The case `README.md` SHALL map every top-level path with role, read depth, authority, and created-at phase. The entry SHALL NOT require `NODES.md`, `state.json`, or a tree scan to state question, phase, next action, entry skill, and gate.

#### Scenario: The router budget

- **WHEN** the workspace gate reads `AGENTS.md`
- **THEN** it is at most 60 lines and 500 words and contains the invariant markers

#### Scenario: The case map

- **WHEN** a top-level path is added without a `README.md` row
- **THEN** the doc-contract test fails

### Requirement: The reference move keeps the v7 gate

The reference move SHALL keep the v7 structure gate. A v7 run's root `NODES.md`, `method-library.md`, and `question-patterns.md` SHALL remain present; a new run SHALL get the root shims and the `reference/` files; no v7 run SHALL be rewritten or migrated.

#### Scenario: A v7 case

- **WHEN** a v7 case is checked with the structure gate
- **THEN** the gate still passes against its existing root files

#### Scenario: A new case

- **WHEN** `bsim init` creates a new case
- **THEN** it has the root shims and `reference/PHASES.md`
- **AND** the v7 structure gate still passes
