# Legacy & dirty-home fixture corpus

Portable pre-upgrade and dirty-host fixtures consumed by
`tests/cli/cross-consumer-dirty-home.e2e.mjs` and copied into temporary
directories at runtime (placeholder tokens `__HOME__`, `__WORKSPACE__`,
`__RUN__`, `__PACK_DIGEST__` are materialized per test without machine-specific
paths):

- `v7-case/` — legacy `run_schema_version: 7` closed case bundle (`state.json` + `RUN_RECORD.md`).
- `schema1-setup/bizsim/setup.json` — legacy schema-1 single-record `setup.json`.
- `stale-claim/` — dead-PID `.bsim.lock` and `.bsim.lock.reclaim` lock residue.
- `legacy-viewer-sessions/blank-non-transient.jsonl` — pre-upgrade blank non-transient viewer session with `cwd` pointing directly at a run bundle (`legacy-cwd-is-run`).
