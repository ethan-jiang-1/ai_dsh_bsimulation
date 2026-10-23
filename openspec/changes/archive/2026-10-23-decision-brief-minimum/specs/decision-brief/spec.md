# decision-brief Delta

## ADDED Requirements

### Requirement: A v9 case has one authored decision brief

A v9 run SHALL author `assessment/DECISION.json` as the only brief source; gates and the projection SHALL read the JSON, not Markdown tables. `bsim brief <run> --write` SHALL render a marked `## Decision brief` region into ASSESSMENT and, when present, FINAL, refusing an invalid brief or a missing marker. `run_schema_version < 9` SHALL be brief-legacy and `--write` SHALL refuse it without migration.

#### Scenario: A v9 brief renders

- **WHEN** a v9 run has a valid `assessment/DECISION.json` and ASSESSMENT carries the region marker
- **THEN** `bsim brief <run> --write` replaces only the region and the rest of ASSESSMENT is byte-identical

#### Scenario: A legacy run is refused

- **WHEN** a run has `run_schema_version: 8` (or no version) and `bsim brief --write` is run
- **THEN** the command refuses, names the schema, and writes no file

#### Scenario: A missing marker is refused

- **WHEN** the target document has no marked `## Decision brief` region
- **THEN** the command refuses and writes no file

### Requirement: The brief carries the required depth by run type

The brief SHALL carry `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, and `provenance`. The run type SHALL set the required depth: a `quick_review` may use `not_declared` where allowed; a `stress_test` SHALL have a falsifier or a named verification step; a `decision_review` SHALL have refs or owner+route for every crux, per-lens dissent or red-team kill criteria, and a review date.

#### Scenario: A quick review with declared gaps

- **WHEN** a `quick_review` has the required call, one crux, one change row, and an owned gap
- **THEN** the brief gate passes

#### Scenario: A decision review without process evidence

- **WHEN** a `decision_review` omits the review date, or a crux has neither refs nor owner+route
- **THEN** the brief gate fails and names the field

### Requirement: Readiness is derived, never authored

The brief SHALL derive `completeness`, `evidence`, `judgments`, and one state from the JSON and the run: `not_ready`, `ready_with_gaps`, `ready`, or `legacy`. `legacy` SHALL mean `run_schema_version < 9` or absent; a v9 run without the brief SHALL be `not_ready` with `missing: ["brief"]`. The brief gate and the cockpit projection SHALL call one function for this state.

#### Scenario: A v9 run before synthesize

- **WHEN** a v9 run has no `assessment/DECISION.json`
- **THEN** readiness is `not_ready` with `missing: ["brief"]`, never `legacy`

#### Scenario: A legacy run

- **WHEN** a run has `run_schema_version: 8`
- **THEN** readiness is `legacy` and the surface shows no readiness word

### Requirement: The brief gate rejects placeholders

The `brief` gate SHALL fail on `TBD`, `TODO`, `...`, `<...>`, a body that is only `Cited <ID>.`, a body repeated from another row, a cell equal to its column name, a `not_verified` crux with no owner or route, and a `not_computed` row with no reason. It SHALL name the field and SHALL NOT grade prose quality.

#### Scenario: A hollow FINAL

- **WHEN** every required FINAL body is `Cited B-001.`
- **THEN** the brief gate fails and names the first field

#### Scenario: A placeholder cell

- **WHEN** a `change` row has a cell equal to its column name
- **THEN** the gate fails and names the row and column

### Requirement: The region digest covers the rendered inputs

The rendered region SHALL carry a digest over the brief JSON (with `brief_digest` omitted) and the latest `candidate_disposition` row; the gate SHALL recompute it. A decision recorded after the last render SHALL make the digest stale and fail the check.

#### Scenario: A stale render after H2

- **WHEN** the latest disposition changes but the region is not re-rendered
- **THEN** the brief or final gate fails naming the digest

## MODIFIED Requirements

### Requirement: FINAL is the sole terminal deliverable

A `closed` run SHALL contain exactly one `deliverables/FINAL.md`. For v9+, FINAL SHALL carry `## Decision brief` in place of `## One-minute summary`; v8 and earlier SHALL keep the twelve current sections. FINAL SHALL NOT exist before the H2 `candidate_disposition` row is recorded, and SHALL be allowed at `reviewed`, `validated`, and `closed`.

#### Scenario: FINAL exists before closure

- **WHEN** FINAL exists and no `candidate_disposition` row is recorded, or the phase is earlier than `reviewed`
- **THEN** the structure gate fails

#### Scenario: FINAL exists after H2

- **WHEN** a run at `reviewed`, `validated`, or `closed` records a `candidate_disposition` decision and contains `deliverables/FINAL.md`
- **THEN** the structure gate passes

#### Scenario: A complete FINAL passes the final gate

- **WHEN** FINAL has every required section, no `TBD` or `TODO`, and the ledger holds a `candidate_disposition` row
- **THEN** `bsim check --gate final` passes and the run may advance to `closed`

#### Scenario: A v9 FINAL

- **WHEN** a v9 run has FINAL at reviewed with `## Decision brief` and H2 recorded
- **THEN** the final gate passes

#### Scenario: A v8 FINAL

- **WHEN** a v8 run has FINAL with the twelve sections including `One-minute summary`
- **THEN** the final gate passes and does not require `## Decision brief`
