## ADDED Requirements

### Requirement: Basis constraints cite the H0 frame

For a v3+ run, a Basis row with `role: constraint` or `role: decision_preference` SHALL carry a `frame_ref` that names an existing `FC-*` or `DP-*` in `frame/GOAL.md`. Any non-empty `frame_ref` SHALL resolve; other roles SHALL leave it empty. A missing frame file or an unknown ref SHALL fail the basis gate. A legacy run without the frame ref contract SHALL keep the old Basis rules.

#### Scenario: A constraint cites a fixed constraint

- **WHEN** a constraint row has `frame_ref: FC-1` and the frame has `FC-1`
- **THEN** the basis gate passes

#### Scenario: A missing frame ref

- **WHEN** a constraint row leaves `frame_ref` empty
- **THEN** the basis gate fails and names the row

#### Scenario: An unknown frame ref

- **WHEN** a decision-preference row cites `DP-9` and the frame has no `DP-9`
- **THEN** the basis gate fails and names the ref

#### Scenario: A legacy Basis

- **WHEN** a v0–v2 run has no `frame_ref` column
- **THEN** the basis gate applies only the old rules
