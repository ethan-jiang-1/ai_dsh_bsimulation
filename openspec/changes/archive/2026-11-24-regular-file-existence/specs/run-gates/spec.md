## ADDED Requirements

### Requirement: A required artifact exists only as a regular file

The structure gate SHALL treat a required artifact path as present only when it is a regular file inside the case. A directory, another entry type, or a missing path SHALL each fail naming the path; a wrong type SHALL NOT be reported as "exists" and SHALL NOT let a later read crash the gate.

#### Scenario: A required path is a directory

- **WHEN** a required artifact such as `RUN.md`, `RUN_RECORD.md`, `frame/GOAL.md`, or `CURRENT.md` is a directory
- **THEN** the structure gate fails naming `<path> is a directory, not a regular file`

#### Scenario: A healthy case

- **WHEN** every required artifact is a regular file
- **THEN** the structure gate keeps its previous verdict
