# Proposal: test-port-isolation

## Why

`tests/cli/setup.e2e.mjs` runs the `bsim doctor` command that `bsim setup` prints.
The printed command carries no `--port`, so doctor falls back to the setup record
or the default 3132. The test therefore assumes 3132 is free; when the dev GUI
holds it, the full suite fails with `FAIL port: 3132 is in use`
([BUG-189](../../../_backlog/bugs/BUG-189-test-suite-port-3132-collision.md)).
The test, not doctor, owns the missing environment assumption.

## 可观察断言

- 入口: `node checks/test/run.mjs --all` while `bash tools/dev/gui.sh` holds 3132.
- 看到: the setup doctor case passes because the test itself holds 3132 and runs the printed command with `--no-port`; the test no longer depends on the host being idle.
- 反例: remove `doctorArgs.push('--no-port')`; the targeted test goes red with `FAIL port: 3132 is in use` while the test still holds the port.

## What Changes

- The test holds `127.0.0.1:3132` for its duration (or treats `EADDRINUSE` as already busy).
- The test appends `--no-port` before executing the printed doctor command; the printed command itself is unchanged.
- 明确不做：no `doctor` predicate change, no `setup` print change, no visible skip.

## Capabilities

### New Capabilities

- none: test-only change; no spec-level behavior.

### Modified Capabilities

- none: `deployment`/`distribution` behavior is unchanged; this is the test's environment ownership.

## Impact

- Owner files: `tests/cli/setup.e2e.mjs`.
- Compatibility: doctor still fails an explicit busy-port check; `--no-port` is unchanged.
- Acceptance: targeted case red before the fix, green after, with 3132 held by the test; `node checks/test/run.mjs --all` green.

## Decomposition

- source_issue: `BUG-189-test-suite-port-3132-collision`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one test-environment contract; one case.
- not_split_because: the busy-port setup and the `--no-port` execution are the same test case.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `tests/cli/setup.e2e.mjs`
- seam: config
- bounded question: who owns the printed doctor command's port assumption?
- adjacent contracts: doctor's explicit port check; setup's printed command.
- evidence seam: e2e test with 3132 held by the test.
- not in scope: product behavior, a new flag, or a visible skip.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the one setup e2e case
- discovery entry: `node checks/test/run.mjs --all`
- earliest capture layer: the test's environment setup
