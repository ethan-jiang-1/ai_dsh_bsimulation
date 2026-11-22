# Proposal: doctor-mode-confinement

## Why

`docs/guides/66-standalone.md` says `bsim doctor` checks the deployment's
**mode** and **workspace confinement**, and that a shared profile without
confinement is a WARN. The command runs neither check: `setup.json` records
`profileMode` and `workspaceConfined`, but nothing reads them
([BUG-208](../../../_backlog/bugs/BUG-208-doctor-mode-confinement.md)). A user on
a shared, unconfined profile therefore gets no warning from the one command whose
job is to say whether the deployment is sound.

## 可观察断言

- 入口: `bsim doctor --workspace <ws> --json` on a setup record with
  `profileMode: "shared"` and `workspaceConfined: false`.
- 看到: a `mode` check naming `shared`, and a `confinement` check that is
  `ok: false` with `level: "warning"`.
- 反例: remove the two `add(...)` calls; the named regression goes red (the
  checks are absent).

## What Changes

- `doctor` derives `mode` from `setup.profileMode` and `confinement` from
  `profileMode` + `workspaceConfined` (shared + unconfined = WARN; dedicated =
  pass; a missing record says so).
- The `deployment` doctor requirement gains the two checks and their scenarios.
- 明确不做：no new flag, no change to the existing check ids or exit codes, no
  change to `--data`.

## Capabilities

### New Capabilities

- none: `deployment` owns the doctor checks.

### Modified Capabilities

- `deployment`: adds the doctor rule that the recorded mode is reported and a
  shared, unconfined profile warns.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`,
  `tests/cli/doctor-checks.e2e.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: the existing 15 checks and the exit code are unchanged; two
  checks are added; `--json` carries two more entries.
- Acceptance: the named regression red then green; a dedicated profile has no
  warning; the guide's sentence is now true.

## Decomposition

- source_issue: `BUG-208-doctor-mode-confinement`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one command's check table.
- not_split_because: the two checks read the same record and answer together.
- landing_order: 1/1.

## Change Focus

- primary owner: `scripts/bsim/commands/doctor.mjs`
- seam: gate
- bounded question: does doctor say what its guide promises about mode and
  confinement?
- adjacent contracts: the setup record's schema; the shared/dedicated refusal in
  `setup`.
- evidence seam: the real `bsim doctor --json`.
- not in scope: new checks beyond the two the guide names.
- triggered policies: `CHARTER.md` (a check table matches its documented list)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `doctor.mjs`'s check list
- discovery entry: `bsim doctor`
- earliest capture layer: the doctor check table
