# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The client tab is read-only and session-local

The client SHALL register each BizSim sidebar tab (`BizSim Cockpit`, `Cases`, `Process`, `Run settings`) with its own type, body, and title; each body SHALL fetch only the projection or case route for the session cwd and SHALL link to FINAL where applicable. No tab SHALL scan a runs root, write a run file, add a second HITL answer path, or fork the Web shell.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the slot and sidebar services
- **THEN** it registers each cockpit tab type, body, and title

#### Scenario: A session cwd

- **WHEN** a body renders for a session
- **THEN** it fetches `/bizsim/projection` for that cwd only

#### Scenario: A write attempt

- **WHEN** a cockpit tab is open
- **THEN** no control writes a run file

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register a `BizSim Cockpit` Start-page guide entry opening the cockpit tab. Each BizSim tab chip SHALL show the 16px mark plus its `bizsim` dictionary label (`BizSim`, `案件`/`Cases`, `过程`/`Process`, `推演设置`/`Run settings`), never a literal. Pending HITL SHALL derive from the decision ledger's phase table: at `reviewed`, `review_route` until recorded, then `candidate_disposition`.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists a BizSim Cockpit capsule

#### Scenario: Picking the capsule

- **WHEN** a user picks BizSim Cockpit
- **THEN** the read-only cockpit tab opens

#### Scenario: The chip

- **WHEN** the active locale is `zh` and the Cases tab is open
- **THEN** its chip shows the 16px mark and `案件`, not an English literal

#### Scenario: The process chip

- **WHEN** the active locale is `zh` and the Process tab is open
- **THEN** its chip shows the 16px mark and `过程`, not an English literal

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`

#### Scenario: The pending HITL matches the decision ledger phases

- **WHEN** a run is at `basis` with no `basis_authorize`, or at `reviewed` with a
  `candidates` review route and no `candidate_selection`
- **THEN** the pending HITL is `basis_authorize` at `basis` and
  `candidate_selection` at `reviewed`, matching `DECISION_PHASES` and
  `DECISION_OPTIONS` from the ledger, not `framed`/`candidates`
