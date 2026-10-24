# cockpit Delta

## MODIFIED Requirements

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register a `BizSim Cockpit` guide entry on the right-sidebar Start page, and picking it SHALL open the existing cockpit tab. Each BizSim tab chip SHALL show the 16px product mark plus the localized label from the `bizsim` dictionary (`BizSim`, `案件`/`Cases`), never a literal. At `reviewed`, the projection SHALL report `review_route` until that decision is recorded, then `candidate_disposition`.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists a BizSim Cockpit capsule

#### Scenario: Picking the capsule

- **WHEN** a user picks BizSim Cockpit
- **THEN** the read-only cockpit tab opens

#### Scenario: The chip

- **WHEN** the active locale is `zh` and the Cases tab is open
- **THEN** its chip shows the 16px mark and `案件`, not an English literal

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the full case from one store. Both surfaces SHALL render the same call, crux, and ask; one refresh SHALL update both; no second fetch. The sidebar ask SHALL list each option's label and consequence, tag recommended and recorded ones, state when none is recommended, and fold beyond three. Neither SHALL write a run file, answer HITL, or scan `runs/`; the sidebar SHALL NOT render a view-selection control.

#### Scenario: A view registers

- **WHEN** the client bundle applies with the slots, conversation, and locale services
- **THEN** it registers `conversation.view` with id `bizsim-decision` and a locale-bound label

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

### Requirement: Chinese copy keeps identifiers in English

When the active locale is Chinese, cockpit copy SHALL translate prose, actions, states, and help, and SHALL keep `BizSim`, `DSH`, `FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`, and `schema` in English. The product name SHALL NOT be translated. Timestamps SHALL render as locale-aware relative copy with the full value on the `title`. The `zh` and `en` dictionaries SHALL carry the same key set.

#### Scenario: A Chinese brief

- **WHEN** the active locale is `zh`
- **THEN** the hero prose is Chinese and `FINAL`, `D-ID`, and `DEC` remain English

#### Scenario: Relative time

- **WHEN** the locale is `zh` and the brief carries an ISO timestamp
- **THEN** the visible copy is relative Chinese and the raw ISO is on the element title

#### Scenario: Dictionary parity

- **WHEN** the `bizsim` dictionaries register
- **THEN** `zh` and `en` have identical key sets and both keep the English identifiers
