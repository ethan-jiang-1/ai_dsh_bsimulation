# Proposal: setup-doctor-hygiene

## Why

`bsim setup` and `bsim doctor` disagree with the deployment they record:

- a valueless `--port` parses as `true`, `Number(true)` is 1, and setup records a port
  nobody asked for (validated only by its range, not its syntax).
- setup creates a `--create` workspace *before* the host preflight, so a missing `dsh`
  exits 2 and leaves the new directory behind.
- setup prints `bsim doctor …` without the workspace it recorded and without the `dsh` it
  used; a no-workspace deployment's printed command then fails, and a custom host is not
  probed when doctor runs without `--dsh`.
- doctor fails `setup-pack-digest` on a normal version-changing upgrade (the record is
  stale, not the install), compares `setup.json.home` as a string (a symlinked spelling of
  the same home fails), and fails a deployment that recorded no workspace.

Cards: [`BUG-147`](../../../_backlog/bugs/BUG-147-doctor-fails-normal-version-upgrade.md)
(primary), [`BUG-149`](../../../_backlog/bugs/BUG-149-setup-valueless-port-records-one.md),
[`BUG-150`](../../../_backlog/bugs/BUG-150-setup-create-residue.md),
[`BUG-157`](../../../_backlog/bugs/BUG-157-setup-prints-failing-doctor-without-workspace.md),
[`BUG-158`](../../../_backlog/bugs/BUG-158-doctor-ignores-recorded-dsh.md),
[`BUG-159`](../../../_backlog/bugs/BUG-159-doctor-symlink-home-false-fail.md).

## 可观察断言

- 入口: `bsim setup`/`bsim doctor` and `pnpm test:e2e`.
- 看到: a valueless flag is a usage error with no record; a failed host preflight leaves no
  `--create` workspace; a version-changing upgrade is a warning and doctor exits 0; the
  printed doctor command exits 0 for the deployment that printed it; seconds after a
  `--dsh` setup, doctor probes that host; a symlinked home passes; a no-workspace
  deployment's doctor exits 0.
- 反例: restore any one behavior; its named regression goes red.

## What Changes

- `scripts/bsim/commands/setup.mjs`: flag validation (including a valueless port) runs
  before the host; the host preflight runs before `--create`; the printed doctor line
  carries `--workspace` and `--dsh`.
- `scripts/bsim/commands/doctor.mjs`: the digest mismatch is a warning when the version
  changed; the recorded `dsh` is the probed host; homes compare by real path; a no-workspace
  record is a warning, not a failure; the setup-record rows move to a helper.
- Six regressions; the old `--create` boundary test now asserts the preflight order.
- 明确不做：changing the record schema, the profile checks, the retry/port policies, or the
  route.

## Capabilities

### New Capabilities

- none: it aligns two commands with the record they own.

### Modified Capabilities

- `deployment`: setup validates flags and leaves no residue on a failed preflight; doctor
  warns on a version-changing upgrade, probes the recorded host, compares homes by tree,
  and tolerates a no-workspace record.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `tests/cli/setup.e2e.mjs`,
  `tests/cli/setup-boundaries.e2e.mjs`, `tests/installation/setup-doctor-boundaries.e2e.mjs`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md` (a re-cut).
- Compatibility: a clean same-version deployment, a valid workspace, and a failing host
  still behave as before; the printed command is a superset (more information, same exit).
- Acceptance: the six regressions red before the change and green after; the e2e lane,
  `pnpm verify:fast`, `prove-red` per card.

## Decomposition

- source_issue: `BUG-147-doctor-fails-normal-version-upgrade`
- change_count: 1
- this_change: none
- carried_issues: `BUG-149-setup-valueless-port-records-one`,
  `BUG-150-setup-create-residue`,
  `BUG-157-setup-prints-failing-doctor-without-workspace`,
  `BUG-158-doctor-ignores-recorded-dsh`, `BUG-159-doctor-symlink-home-false-fail`
- why_this_many: one "the record describes the deployment" rule over setup and doctor.
- not_split_because: both commands read the same record and the printed command couples
  them; splitting would leave one side's fix unverified by the other.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the setup flag/preflight order and the doctor comparisons
- seam: protocol
- bounded question: Does the recorded deployment describe the live one?
- adjacent contracts: the setup record, the profile checks, the port policy.
- evidence seam: the e2e suite with a fake host and a real profile.
- not in scope: the record schema, the routes, or the profile checks.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `setup.mjs`/`doctor.mjs`
- discovery entry: `bsim setup`/`bsim doctor`
- earliest capture layer: the flag/preflight and the record comparison
