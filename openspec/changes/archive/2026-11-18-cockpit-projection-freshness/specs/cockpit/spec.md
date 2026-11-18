## MODIFIED Requirements

### Requirement: The cockpit reads one host projection

The cockpit SHALL read one host projection route, poll it on a bounded interval, and
serve both the sidebar and the full view from one store. A response SHALL apply only to
the request that produced it: a stale response SHALL NOT overwrite a newer one, and a
`no-run` refusal SHALL clear the previous projection data so the panel renders the
no-case state instead of the last case.

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view read the same snapshot with one fetch

#### Scenario: A late response

- **WHEN** an older projection request resolves after a newer one for the same key
- **THEN** the store keeps the newer snapshot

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

#### Scenario: A no-case refusal clears stale data

- **WHEN** a session that previously projected a case answers `no-run`
- **THEN** the store drops the previous data and the panel renders the no-case state

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the
full case from one store. Its injection SHALL carry the session id; the view SHALL key the
projection by `session:<id>` and render it even when cwd is absent. Both surfaces SHALL
render the same call, crux, and ask; one refresh SHALL update both with one fetch. Neither
SHALL write a run file, answer HITL, or scan `runs/`; the sidebar SHALL NOT render a
view-selection control.

#### Scenario: A view registers

- **WHEN** the client bundle applies with the slots, conversation, and locale services
- **THEN** it registers `conversation.view` with id `bizsim-decision` and a locale-bound label

#### Scenario: The injection carries the session

- **WHEN** the host injects the view for a session
- **THEN** the props carry that session id and the projection URL is `?session=<id>`

#### Scenario: A session without a workspace yet

- **WHEN** the injected cwd is absent but a valid session projection exists
- **THEN** the view renders the document instead of the no-workspace state

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view show the same call, crux, and ask from one store, with one fetch

#### Scenario: Ask options

- **WHEN** the ask carries three options with a recommended and a recorded one
- **THEN** the Brief lists label and consequence for each, tags the recommended and recorded ones, and offers no answer control

#### Scenario: No recommendation

- **WHEN** the ask's `recommended` is empty
- **THEN** the Brief says no option is recommended instead of `无`

#### Scenario: Folded options

- **WHEN** the ask carries more than three options
- **THEN** the Brief shows three and a control to reveal the rest

#### Scenario: Open full case

- **WHEN** the sidebar renders the compact Brief
- **THEN** it shows no view-selection control; the user selects the `Decision` tab

#### Scenario: No answer control

- **WHEN** either surface renders
- **THEN** it offers no HITL answer control and writes no run file
