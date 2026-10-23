# cockpit Specification

## Purpose

Define the read-only cockpit: one host run projection and one right-sidebar
client tab, with no browser filesystem scan and no write path.

## Requirements

### Requirement: The cockpit reads one host projection

A read-only cockpit SHALL obtain a run projection from the pack's host route, not from a browser filesystem scan. The projection SHALL include run id/path/type, phase, status, iteration, schema version, Basis total/gap/decision-critical counts, scenario names, panel status/consensus/dissent, pending HITL, block request, and FINAL path/existence. The host SHALL accept only a directory with `state.json` and `RUN_RECORD.md`, read only known files, and write nothing.

#### Scenario: A valid run

- **WHEN** the projection reads a reviewed run
- **THEN** it returns the phase, gap count, scenarios, panel status, pending HITL, and FINAL path

#### Scenario: A non-run path

- **WHEN** the host route receives a directory without `state.json`/`RUN_RECORD.md`
- **THEN** it returns 404 and no projection

#### Scenario: A read leaves the bundle unchanged

- **WHEN** the projection runs twice
- **THEN** the run files are byte-identical

### Requirement: The client tab is read-only and session-local

The client SHALL register one right-sidebar tab type, body, and title; the body SHALL fetch only the projection for the session cwd and SHALL link to FINAL. It SHALL NOT scan a runs root, write a run file, add a second HITL answer path, or fork the Web shell.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the slot and sidebar services
- **THEN** it registers the cockpit type, body, and title

#### Scenario: A session cwd

- **WHEN** the body renders for a session
- **THEN** it fetches `/bizsim/projection` for that cwd only

#### Scenario: A write attempt

- **WHEN** the cockpit is open
- **THEN** no control writes a run file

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
