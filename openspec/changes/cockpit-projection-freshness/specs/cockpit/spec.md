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

#### Scenario: A no-case refusal clears stale data

- **WHEN** a session that previously projected a case answers `no-run`
- **THEN** the store drops the previous data and the panel renders the no-case state

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the
full case from one store. The view's injection SHALL carry the session id it was opened
for; the view SHALL key its projection by that session (`session:<id>`) and SHALL render
the projection even when the session has no workspace path yet. Both surfaces SHALL render
the same call, crux, and ask; one refresh SHALL update both; no second fetch. The sidebar
ask SHALL list each option's label and consequence, tag recommended and recorded ones,
state when none is recommended, and fold beyond three. Neither SHALL write a run file,
answer HITL, or scan `runs/`; the sidebar SHALL NOT render a view-selection control.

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
