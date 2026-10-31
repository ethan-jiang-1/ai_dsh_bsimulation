# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The cockpit reads one host projection

A read-only cockpit SHALL obtain one host projection for the session's bound
run, not a browser scan and not the raw session directory. It SHALL return run
identity, derived readiness, the parsed brief, missing fields, process evidence,
the ask, provenance, audit counts, FINAL path/existence, and a legacy flag; read
only known files; write nothing; and return a degraded projection with an error
list for a half-written JSON. `legacy` SHALL mean `run_schema_version < 9`; a v9
run without a brief is `not_ready`, never legacy.

#### Scenario: A valid run

- **WHEN** the projection reads a reviewed v9 run with a rendered brief
- **THEN** it returns the run, readiness, the parsed brief, the ask, and the FINAL
  path/existence

#### Scenario: A non-run path

- **WHEN** the resolved run is not a run bundle
- **THEN** the projection reports an error instead of scanning for one

#### Scenario: A read leaves the bundle unchanged

- **WHEN** a projection is produced
- **THEN** no file under the run is written

#### Scenario: A v9 run before the brief

- **WHEN** the projection reads a v9 run with no `assessment/DECISION.json`
- **THEN** `readiness.state` is `not_ready` and `missing[]` names `brief`, never
  `legacy`

#### Scenario: A half-written brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** the projection returns a degraded shape with `brief: null` and
  `errors[]`, not a 500

#### Scenario: A v8 run

- **WHEN** the run has `run_schema_version` below 9
- **THEN** the projection carries `legacy` and no parsed brief
