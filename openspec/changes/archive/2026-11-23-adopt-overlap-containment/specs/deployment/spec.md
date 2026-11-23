## ADDED Requirements

### Requirement: bsim adopt rejects overlapping source and target paths before staging

`bsim adopt` SHALL enable `checkOverlap: true` on `withCaseMove` so any target workspace inside the source case (or source inside the target) fails before `runs/` creation or staging copy.

#### Scenario: Target workspace inside source case is rejected cleanly

- **WHEN** `bsim adopt <src> --workspace <src>/subws --slug self` is invoked
- **THEN** the command exits `2` reporting `the target is inside the source`, does not create `<src>/subws/runs`, and leaves `<src>` intact
