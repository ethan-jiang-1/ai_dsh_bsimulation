## MODIFIED Requirements

### Requirement: bsim check evaluates one named gate and audits failures

`bsim check` SHALL require `--gate` (`all`/`full` run every gate) and print `PASS` only when all pass. With `--json`, it SHALL emit `gate`, `ok`, `code`, `errors`, `note`, `digest`, `parts`, and `hints` via `deriveGateHints()` (shared with `bizsim_check`); without `--json`, a failure SHALL print the same capped hints after its errors. Failing checks SHALL log `check:<gate> | FAIL` under lock without changing state; passing checks stay silent; failures SHALL be data.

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

#### Scenario: bsim check --json shares deriveGateHints parity and error code with bizsim_check

- **WHEN** `bsim check <run> --gate basis --json` and composite `--gate basis/sources --json` fail versus `--gate structure --json` passing or a legacy-skipped gate running
- **THEN** failures emit `code: "BIZSIM_GATE_FAILED"`, per-part results, and `hints[]` identical to `bizsim_check` (`deriveGateHints()`) while still appending the FAIL audit row; passes emit `ok: true`, `code: null`, and omit `hints`; and without `--json` the same failure prints `FAIL <gate>`, each error, and the same capped `deriveGateHints()` hints (file, section_or_key, allowed_values when present, command when present)

#### Scenario: bsim check text output names the repair coordinate for an unknown sources field

- **WHEN** `bsim check <run> --gate sources` fails with `unknown kind`, `unknown requirement`, or `basis/sources.json schema must be 1` without `--json`
- **THEN** the text output prints the same error lines and a hint naming `basis/sources.json` (or `basis/BASIS.md`) with the gate's allowed values, or the top-level `schema` key for the schema error
