# Spec Delta

## ADDED Requirements

### Requirement: A v11 run declares a run posture

A run with `run_schema_version` 11 or later SHALL carry a `## Run posture` table
in `frame/GOAL.md` with the columns `field | value | source | note`. It SHALL
declare exactly one row each for `family`, `evidence`, and `output`; a
`conventions` row MAY appear. `source` SHALL be `declared`, `derived`, or
`default`; a `derived` row SHALL carry a non-placeholder `note`. A v10 or older
run SHALL NOT be required to carry the table.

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

### Requirement: Run posture values are closed enums

`family` SHALL be one of `underwriting`, `strategic-positioning`,
`operational-feasibility`, `decision-analysis`, `diligence`, or
`scenario-planning`. `evidence` SHALL be one of `bp_only`, `public_research`,
`internal_data`, or `named_human`. `output` SHALL be one of `brief`,
`one_pager`, or `board_memo`. An unknown value, an unknown field, or a duplicate
field SHALL fail the `frame` gate.

#### Scenario: An unknown family fails

- **WHEN** a posture row says `family: platform` or `evidence: web`
- **THEN** the `frame` gate fails naming the row and field

#### Scenario: A duplicate field fails

- **WHEN** the table has two `output` rows
- **THEN** the `frame` gate fails naming the duplicate

### Requirement: The compass names the run posture

`CURRENT.md` SHALL carry one `- posture:` line derived from the frame: the three
declared values when the table is valid, and `none` when the run has no posture
table. The line SHALL be written by `bsim` on the same status/advance writes as
the rest of the compass; it SHALL NOT be a second state or a writable surface.

#### Scenario: A v11 run shows its posture

- **WHEN** `bsim status` writes the compass for a v11 run with a valid posture
- **THEN** `CURRENT.md` contains `- posture: family=…, evidence=…, output=…`

#### Scenario: A run without posture shows none

- **WHEN** the compass is written for a run with no posture table
- **THEN** the line is `- posture: none`
