## ADDED Requirements

### Requirement: Rerun directory rotation rejects target collisions and rolls back partial moves

`rotateRunIterationDirs` SHALL preflight `history/iter-<old>` for non-directory targets or colliding iteration subdirectories before moving any case directory, and SHALL roll back all moved and copied directories with `GrammarError` (`G20`) if any rename or template copy fails.

#### Scenario: Pre-existing history/iter-0/panel prevents partial rotation

- **WHEN** `history/iter-0/panel` already exists on disk and `bsim rerun` is invoked
- **THEN** `bsim rerun` fails non-zero before moving any directory and leaves `assessment/`, `candidates/`, `pev/`, `panel/`, `history/iter-0/panel`, and `state.json` intact
