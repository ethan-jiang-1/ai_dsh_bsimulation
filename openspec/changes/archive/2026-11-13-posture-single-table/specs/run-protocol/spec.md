# Spec Delta — run-protocol

## MODIFIED Requirements

### Requirement: A v11 run declares a run posture

A run with `run_schema_version` 11 or later SHALL carry exactly one
`## Run posture` table in `frame/GOAL.md` with the columns
`field | value | source | note`. It SHALL declare exactly one row each for
`family`, `evidence`, and `output`; a `conventions` row MAY appear. `source`
SHALL be `declared`, `derived`, or `default`; a `derived` row SHALL carry a
non-placeholder `note`. A second `## Run posture` heading or table SHALL fail the
gate. A v10 or older run SHALL NOT be required to carry the table.

#### Scenario: A valid posture passes

- **WHEN** a v11 run has the three required rows and every value and source is
  in its enum
- **THEN** `bsim check --gate frame` passes

#### Scenario: A missing table fails

- **WHEN** a v11 run's `frame/GOAL.md` has no `## Run posture` table
- **THEN** the `frame` gate fails naming the missing table

#### Scenario: A derived row needs a reason

- **WHEN** a posture row has `source: derived` and an empty or placeholder
  `note`
- **THEN** the `frame` gate fails naming the row

#### Scenario: A legacy run keeps the old rule

- **WHEN** a v10 run has no `## Run posture` table
- **THEN** the `frame` gate applies only the pre-v11 frame rules

#### Scenario: A duplicate posture table fails

- **WHEN** a v11 frame has a second `## Run posture` heading or table
- **THEN** the `frame` gate fails naming the duplicate section, and
  `CURRENT.md` shows `posture: none`
