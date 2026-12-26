## MODIFIED Requirements

### Requirement: Closed runs publish only after present via log or portable receipt

Advancing to `closed` SHALL set `closed_unpublished` until `bsim publish` verifies `FINAL.md` presentation via a readable session log or contained `logs/present.jsonl` receipt. When a readable session log exists, `bsim publish` SHALL reconcile the receipt against the log, and on `v14+` non-`quick_review` runs SHALL also require `checkPev(runDir).validator_provenance === 'session_verified'`. When no log is readable (including unset `DSH_HOME`), a matching receipt SHALL suffice (`R-021`).

#### Scenario: Closed run stays unpublished until verified log or reconciled receipt

- **WHEN** a run closes, publishes with a valid receipt, or presents a receipt whose `seq` disagrees with a readable session log
- **THEN** closure enters `closed_unpublished`, valid evidence publishes `accepted_working_view`, and log/receipt disagreement fails closed naming both paths

#### Scenario: v14 publish requires session_verified only when a session log is readable

- **WHEN** a `v14+` non-`quick_review` run calls `bsim publish` with a readable log lacking `session_verified` versus with unset `DSH_HOME` and a valid `logs/present.jsonl` receipt
- **THEN** the readable-log run fails naming `validator provenance`, while the offline receipt-only run succeeds (`R-021`)
