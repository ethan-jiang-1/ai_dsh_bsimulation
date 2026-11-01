# Tasks

## 1. Red tests

- [x] 1.1 `tests/cli/workspace-resolve.test.mjs`: table for `list/index/doctor/start`
  × explicit/env/record/ancestor/none; `BSIM_CASES` and `--data` fail.
- [x] 1.2 `tests/cli/read-path.test.mjs`: real CLI, not the removed resolver;
  empty dir and run-inside fail-closed.
- [x] 1.3 `tests/lib/cockpit/new-case.test.mjs`: missing workspace is a 400;
  no legacy root write.
- [x] 1.4 `tests/lib/host/trace-provenance.test.mjs`: workspace + working-dir
  passes; cwd-is-run fails with migration; wrong run fails.
- [x] 1.5 `tests/cli/removed-flags.test.mjs`: `BSIM_CASES`/`--data`/positional
  init fail with actionable text.

## 2. Resolver and create route

- [x] 2.1 `scripts/bsim/commands/runs.mjs`: delete the private resolver; use
  `resolveTarget`; add `--workspace` to list/index.
- [x] 2.2 `scripts/bsim/commands/doctor.mjs`: add `--workspace`; report
  workspace/run-set; reject `BSIM_CASES`.
- [x] 2.3 `scripts/bsim/commands/start.mjs`: add `--home`; report failures;
  explicit failure is fatal.
- [x] 2.4 `src/cockpit/new-case.mjs`: require a workspace; delete the legacy
  fallback; route returns 400.
- [x] 2.5 `scripts/bsim/commands/setup.mjs`: reject `--data`; no `casesRoot`
  record/output.

## 3. Provenance

- [x] 3.1 `src/lib/session-log.mjs`: summarize `working-directory/change`.
- [x] 3.2 `src/lib/trace.mjs` / `src/lib/gates/trace.mjs`: require workspace +
  working-dir; reject cwd-is-run.
- [x] 3.3 `src/host/session-link.mjs`: link via the bound run; visible failure.
- [x] 3.4 release smokes: `--workspace`/`init --workspace`; removed-flags test.

## 4. Docs and trace

- [x] 4.1 `docs/design/50-run-state.md`, `70-feedback-and-traces.md`,
  `15-run-protocol-map.md`, `docs/spec-trace.md`; `docs/decisions.md` D90.
- [x] 4.2 `openspec/specs` delta: deployment rename/resolver; run-gates trace.

## 5. Closeout

- [x] 5.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [x] 5.2 Fill Delivery Record; archive with `--issue`.
- [x] 5.3 Do not claim page/model evidence that was not run.

## Delivery Record

- 外部行为: one workspace resolver serves `list/index/doctor/start`; `BSIM_CASES`,
  `--data`, `casesRoot` fail with a removal message; the create route requires a
  workspace; the trace gate accepts a project workspace + bound run and rejects
  cwd-is-run; the release smokes use `--workspace`.
- 影响面: `scripts/bsim/commands/{runs,doctor,start,setup}.mjs`,
  `src/cockpit/new-case.mjs`, `src/lib/{session-log,trace}.mjs`,
  `src/lib/gates/trace.mjs`, `src/host/session-link.mjs`,
  `checks/release/profile-smoke.mjs`, `checks/release/home-canary-smoke.mjs`,
  `docs/spec-trace.md`, `docs/decisions.md` D90.
- 实际跑了什么: `pnpm test` 800 pass / 0 fail; `pnpm verify` 13 gates PASS;
  `pnpm openspec:check` PASS. Verified live: `bsim list --workspace` and
  `index --workspace`; `BSIM_CASES`/`--data` fail with removal text; init refuses
  a workspace inside the pack before writing.
- 未执行的检查: real model turn; page/session probe (no built client); Desktop;
  sandbox write-boundary probe.

## Deviation Register

- page/session probe: not run (no built Web client); contract/CLI/trace tests
  stand in for the code path, not for page evidence.
