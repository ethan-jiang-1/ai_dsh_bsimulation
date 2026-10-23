# cockpit Delta

## MODIFIED Requirements

### Requirement: The cockpit reads one host projection

A read-only cockpit SHALL obtain one host projection, not a browser scan. It SHALL return run identity, derived readiness, the parsed brief, missing fields, process evidence, the ask, provenance, audit counts, FINAL path/existence, and a legacy flag; read only known files; write nothing; and return a degraded projection with an error list for a half-written JSON. `legacy` SHALL mean `run_schema_version < 9`; a v9 run without a brief is `not_ready`, never legacy.

#### Scenario: A valid run

- **WHEN** the projection reads a reviewed v9 run with a rendered brief
- **THEN** it returns the run, readiness, the parsed brief, the ask, and the FINAL path/existence

#### Scenario: A non-run path

- **WHEN** the host route receives a directory without `state.json`/`RUN_RECORD.md`
- **THEN** it returns 404 and no projection

#### Scenario: A read leaves the bundle unchanged

- **WHEN** the projection runs twice
- **THEN** the run files are byte-identical

#### Scenario: A v8 run

- **WHEN** the projection reads a `run_schema_version: 8` run with no `DECISION.json`
- **THEN** `legacy` is true, `brief` is null, and the surface shows no readiness word

#### Scenario: A v9 run before the brief

- **WHEN** the projection reads a v9 run with no `assessment/DECISION.json`
- **THEN** `readiness.state` is `not_ready` and `missing[]` names `brief`, never `legacy`

#### Scenario: A half-written brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** the projection returns a degraded shape with `brief: null` and `errors[]`, not a 500

## ADDED Requirements

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the full decision case from the same store as the sidebar. Both surfaces SHALL render the same call, crux, and ask; one refresh SHALL update both; neither SHALL fetch its own copy. The view SHALL NOT write a run file, answer HITL, or scan `runs/`; `Open full case` SHALL activate the view through the public conversation binding.

#### Scenario: A view registers

- **WHEN** the client bundle applies with the slots, conversation, and locale services
- **THEN** it registers `conversation.view` with id `bizsim-decision` and a locale-bound label

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view show the same call, crux, and ask from one store, with one fetch

#### Scenario: Open full case

- **WHEN** the user picks `Open full case` in the sidebar
- **THEN** the session binding's `activate('bizsim-decision')` selects the view

#### Scenario: No answer control

- **WHEN** either surface renders
- **THEN** it offers no HITL answer control and writes no run file
