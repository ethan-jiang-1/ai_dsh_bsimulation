## MODIFIED Requirements

### Requirement: Rerun executes an atomic material iteration with collision rollback

For a run at `simulated`, `reviewed`, or `validated`, `bsim rerun` SHALL archive iteration dirs under `history/`, snapshot present `basis/{basis,sources}.json` into `history/iter-<n>/basis/` (leaving live `basis/` intact), increment `iteration`, return to `basis`, and commit state and compass atomically. Collisions, symlinks, or commit failures SHALL roll back moves and snapshots. `bsim diff` SHALL report read-only cross-iteration changes, degrading cleanly when prior `basis/` is absent.

#### Scenario: Atomic rerun rotates evidence and rolls back on collision or commit failure

- **WHEN** `bsim rerun` succeeds at `simulated`, collides with an existing history target, encounters a symlinked `basis/basis.json`, or fails during state/compass commit
- **THEN** successful reruns archive evidence plus `history/iter-<n>/basis/{basis,sources}.json` while keeping live `basis/` intact and return to `basis`, while collisions, symlinks, or commit failures roll back all moves and snapshot residue

#### Scenario: bsim diff reports cross-iteration changes read-only and degrades without prior basis snapshot

- **WHEN** `bsim diff <run> [--from <n>] [--to <n>] [--json]` runs after a rerun with changed `basis`, metrics, panel verdicts, and `DECISION.json` call, versus missing `history/iter-0/basis/` or `iteration === 0`
- **THEN** it reports structured basis/metric/panel/decision diffs without mutating `state.json`, and degrades gracefully when prior `basis/` is absent or no prior iteration exists
