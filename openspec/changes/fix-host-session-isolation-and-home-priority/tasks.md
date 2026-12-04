# Tasks

## 1. Host session isolation and DSH_HOME priority

- [x] 1.1 Write RED regression tests in `tests/lib/host/host-workspace.spec.mjs` (`single-run fallback refuses owned case for foreign session while keeping unowned fallback`) and `tests/lib/evidence/session-log.spec.mjs` (`DSH_HOME outranks ambient BSIM_HOME across session lookup, pev gate, and trajectory diagnosis`).
- [x] 1.2 Implement ownership & corrupt-state check in `packages/bizsim-pack/src/host/workspace.mjs` and `DSH_HOME`-first lookup in `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, and `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`.
- [x] 1.3 Verify GREEN across host, evidence, installation home-resolution, and defensive-coverage test suites plus `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: DSH host runtime hooks (`sessionDirectoryOf`, `installSessionLink`) and CLI evidence commands (`checkPev`, `diagnoseRun`).
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-539-session-dir-single-run-leaks-owned-case` and `pnpm backlog:prove-red BUG-541-session-log-bsim-home-overrides-dsh-home` turn the respective regression tests red and restore green.

## Delivery Record

- 外部行为: Foreign sessions are isolated from owned single-run bundles; active `DSH_HOME` consistently takes precedence over ambient `BSIM_HOME` in session log and trace/PEV lookup.
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `checks/test/suite-census.json`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: Cross-session HITL/egress leak and split-brain session lookup across `$BSIM_HOME`/`$DSH_HOME`.
- 选层理由: `host-workspace.spec.mjs` and `session-log.spec.mjs` exercise the exact runtime resolution functions (`resolveRunForSession`, `describeSessionLookup`, `checkPev`, `diagnoseRun`).
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/host/host-workspace.spec.mjs tests/lib/host/host-directory.spec.mjs tests/lib/host/host-apply.spec.mjs tests/lib/host/host-default-workspace.spec.mjs tests/lib/evidence/session-log.spec.mjs tests/lib/evidence/trajectory-diagnose.spec.mjs tests/installation/home-resolution.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (75/75 pass), `pnpm verify:fast`.
- 证据坐标: `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`.
- 先红检查: Both regression tests failed prior to the production edits (observed foreign run leakage and `bsim-stale-home` selection).
- 未执行的检查: full suite (`pnpm test`, `pnpm verify --strict-warnings`) deferred to cluster batch closeout settlement.

## Deviation Register

- none: fixed directly under existing host-boundary and evidence contracts without spec delta.
