## ADDED Requirements

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register a `BizSim Cockpit` guide entry on the right-sidebar Start page, and picking it SHALL open the existing cockpit tab. At `reviewed`, the projection SHALL report `review_route` until that decision is recorded, then `candidate_disposition`.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists a BizSim Cockpit capsule

#### Scenario: Picking the capsule

- **WHEN** a user picks BizSim Cockpit
- **THEN** the read-only cockpit tab opens

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`
