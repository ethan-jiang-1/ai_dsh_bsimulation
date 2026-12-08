# Spec Delta

## MODIFIED Requirements

### Requirement: Case artifact reads stay contained and fail closed on wrong file kinds

A gate that reads a case artifact SHALL report a wrong file kind (a directory or
an unreadable entry) as data naming the artifact, SHALL NOT surface a kernel
errno or a `gate crashed:` prefix, and SHALL NOT throw to the caller. Grammar and
containment violations keep their `GNN` rules; a missing artifact keeps its
missing notice.

#### Scenario: Escaping symlinks, directory-for-file swaps, and corrupt state.json fail closed

- **WHEN** a required artifact is a symlink escaping the case, a directory where a
  file belongs, or `state.json` is corrupt
- **THEN** the gate fails naming `G17`/`G18`, the wrong file kind, or the
  `state:` error, and the call does not throw

#### Scenario: An artifact swapped for a directory

- **WHEN** a required artifact path is a directory instead of a regular file
- **THEN** the gate fails with `<artifact> is a directory, not a regular file`
  and the error carries no errno, no absolute path, and no `crashed` prefix

### Requirement: Derived CURRENT.md compass is singular, complete, and gate-aligned

`CURRENT.md` SHALL carry each derived field line once and SHALL match the case's
derived question, posture, phase, status, language, iteration, schema, active
decision and active candidate. Its `- Gate:` line SHALL equal the exact gate set
`phaseGates(run_type, target)` derives for the case's phase (or the documented
decision-step text), so a weakened or edited line fails `structure`.

#### Scenario: Repeated field, forged posture/question, or drifted Gate line fails structure

- **WHEN** `CURRENT.md` repeats a derived field, forges its posture or question,
  or its `- Gate:` line disagrees with `phaseGates`
- **THEN** `bsim check --gate structure` fails naming the drift

#### Scenario: A weakened Gate line

- **WHEN** a reviewed-phase `CURRENT.md` advertises only `structure` instead of
  the derived set, or deletes the `- Gate:` line
- **THEN** `bsim check --gate structure` fails naming the drift, and a correct
  line passes

### Requirement: bsim check evaluates one named gate and audits failures

`bsim check` SHALL require `--gate` (`all`/`full` evaluate every gate; missing
`--gate` exits non-zero) and print `PASS` only when all evaluated gates pass. A
failing standalone check SHALL acquire the run lock before appending one
`check:<gate> | FAIL` row to `logs/checks.md` without altering `state.json` or
`CURRENT.md`; a passing check stays lock-free and silent. A gate SHALL fail on
the shape its requirement forbids, and every failure SHALL be data.

#### Scenario: Failing standalone check appends audit row while passing check stays silent

- **WHEN** `bsim check <run> --gate panel` fails versus `bsim check <run> --gate structure` passing
- **THEN** the failure appends one `check:panel` FAIL row leaving `state.json` untouched, while the passing check writes nothing

#### Scenario: Failing check serializes audit row under the run lock

- **WHEN** `.bsim.lock` is held by another writer beyond `BSIM_LOCK_WAIT_MS` versus released within budget during a failing `bsim check`, or held during a passing `bsim check`
- **THEN** timeout reports the lock owner on stderr without writing `logs/checks.md`, waiting within budget appends one complete row, and passing checks exit 0 without waiting

#### Scenario: A gate goes red on placeholders, unresolved ids, and wrong file kinds

- **WHEN** a required prose section is a placeholder block or a cell is `TBD`; a
  `- Gate:` line disagrees with `phaseGates`; a driver cites an undeclared
  `B-*`; two source views disagree; the record repeats `run_id`; an H2 option is
  outside the enum; a plan level is illegal at the phase; a `strong_oppose`
  verdict surfaces no H1 option; or an artifact is a directory
- **THEN** the owning gate fails naming the section/row/field/option/artifact,
  and the message carries no kernel errno or `gate crashed:` prefix
