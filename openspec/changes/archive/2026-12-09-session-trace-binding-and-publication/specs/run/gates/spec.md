# Spec Delta

## MODIFIED Requirements

### Requirement: Trace gate requires provable turn provenance and goal completion

`bsim check --gate trace` SHALL require a `lead` session whose log binds header
`cwd` to the project workspace and its **last committed**
`working-directory/change` `cwd` to the run (rejecting legacy cwd-is-run), plus
the Lead tool face, visible non-reasoning assistant output, and a final
`turn/end`. For terminal phases (`closed`, `closed_unpublished`,
`accepted_working_view`), it SHALL require a `goal/change` goal with non-empty
objective and phase `complete`.

#### Scenario: Failed turn, reasoning-only output, foreign cwd, or incomplete goal fails trace

- **WHEN** the linked Lead session ends in `turn/failed`, emits only reasoning blocks, mismatches workspace/run cwd, or closes without a `complete` run goal
- **THEN** `bsim check --gate trace` fails naming the provenance or goal violation

#### Scenario: An unclosed final turn, a moved session, or a torn tail

- **WHEN** the log's last turn starts without a closer, the session's last
  committed working directory is another run, a session names a stale recorded
  owner whose log is absent, or the log's final zstd frame is torn
- **THEN** the gate fails the open turn (never reusing an earlier turn's `end`),
  `TRACE.md` labels the foreign session as another directory and not this run,
  a verified session may relink the stale owner, and the complete frames before
  a torn tail stay readable

### Requirement: Publishing requires a contained present record and audits failures

`bsim publish` SHALL set `accepted_working_view` only when `FINAL.md` exists and
present evidence (session log or contained `logs/present.jsonl` receipt,
reconciled when both are readable) resolves to `FINAL.md`. Receipt containment
(`G17`/`G18`) and read errors (`EISDIR`, escaping symlinks) SHALL be checked
before reading receipts, and any publish refusal SHALL append a
`publish | FAIL` row to `logs/checks.md` without changing status.

#### Scenario: Valid present evidence publishes while missing, mismatched, or escaping receipts audit FAIL

- **WHEN** the receipt is missing, names another file, is a symlink, or is unreadable, versus a valid present event
- **THEN** only the valid evidence publishes and every refusal appends one FAIL row

#### Scenario: A torn log tail never widens the receipt check

- **WHEN** the session log's last frame is torn while a stale receipt names `deliverables/FINAL.md`
- **THEN** the committed frames remain readable and the stale receipt is still
  refused, so a truncated evidence file cannot turn into a publish
