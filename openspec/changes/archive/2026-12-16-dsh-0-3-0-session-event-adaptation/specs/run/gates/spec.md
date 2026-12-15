# run/gates Delta Specification

## MODIFIED Requirements

### Requirement: Trace gate requires provable turn provenance and goal completion

`bsim check --gate trace` SHALL require a `lead` session whose header `cwd` and last committed working-directory change bind to the run, plus the Lead tool face, visible non-reasoning assistant output, and a final `turn/end`. It accepts DSH 0.3.0 `workspace-root/change` and stored `working-directory/change` events. For terminal phases (`closed`, `closed_unpublished`, `accepted_working_view`), it SHALL require a `goal/change` goal with non-empty objective and phase `complete`.

#### Scenario: Failed turn, reasoning-only output, foreign cwd, or incomplete goal fails trace

- **WHEN** the linked Lead session ends in `turn/failed`, emits only reasoning blocks, mismatches workspace/run cwd, including a legacy header `cwd` set to the run, or closes without a `complete` run goal
- **THEN** `bsim check --gate trace` fails naming the provenance or goal violation

#### Scenario: 0.3.0 workspace-root/change and stored legacy event names both bind

- **WHEN** a session's last committed working-directory change uses the 0.3.0 `workspace-root/change` event or the stored `working-directory/change` event with the run as its `cwd`
- **THEN** the gate resolves the same session-to-run binding in both cases

#### Scenario: An unclosed final turn, a moved session, or a torn tail

- **WHEN** the log's last turn starts without a closer, the session's last committed working directory is another run, a session names a stale recorded owner whose log is absent, or the log's final zstd frame is torn
- **THEN** the gate fails the open turn (never reusing an earlier turn's `end`), `TRACE.md` labels the foreign session as another directory and not this run, a verified session may relink the stale owner, and the complete frames before a torn tail stay readable
