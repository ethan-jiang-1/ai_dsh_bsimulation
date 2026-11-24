## ADDED Requirements

### Requirement: A lane iteration number names exactly one directory

A PEV lane SHALL NOT contain two `iter-*` directories whose numeric part is equal. A duplicate SHALL fail the PEV gate naming both directories.

#### Scenario: iter-01 beside iter-1

- **WHEN** a lane holds `iter-1` and `iter-01`
- **THEN** the PEV gate fails naming both as the same iteration
