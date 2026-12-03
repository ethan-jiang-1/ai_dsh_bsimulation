## MODIFIED Requirements

### Requirement: bsim check evaluates one named gate and audits failures

`bsim check` SHALL require `--gate` (`all`/`full` evaluate every gate; missing `--gate` exits non-zero) and print `PASS` only when all evaluated gates pass. A failing standalone `bsim check` SHALL acquire the run lock before appending one `check:<gate> | FAIL` row to `logs/checks.md` without altering `state.json` or `CURRENT.md` (reporting lock timeout on stderr without changing exit code 1); a passing check SHALL stay lock-free and silent.

#### Scenario: Failing standalone check appends audit row while passing check stays silent

- **WHEN** `bsim check <run> --gate panel` fails versus `bsim check <run> --gate structure` passing
- **THEN** the failure appends one `check:panel` FAIL row leaving `state.json` untouched, while the passing check writes nothing

#### Scenario: Failing check serializes audit row under the run lock

- **WHEN** `.bsim.lock` is held by another writer beyond `BSIM_LOCK_WAIT_MS` versus released within budget during a failing `bsim check`, or held during a passing `bsim check`
- **THEN** timeout reports the lock owner on stderr without writing `logs/checks.md`, waiting within budget appends one complete row, and passing checks exit 0 without waiting
