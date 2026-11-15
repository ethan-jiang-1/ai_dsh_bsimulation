# Proposal: setup-cli-preflight

## Why

A profile can select `dsh-bizsim-pack` and carry
`node_modules/dsh-bizsim-pack/package.json` while the pack layer has no
`scripts/bsim/cli.mjs`. `bsim setup` currently builds the CLI path, writes the
deployment record, and exits 0; `bsim doctor` then reports `FAIL pack-cli`. The
two commands disagree about what "installed" means.

Contract: `openspec/specs/deployment/spec.md` "Setup records an installed
deployment" requires setup to verify the pack "in `dsh.profile.bundles` and on
disk" before it writes the record, including the CLI path. A path that does not
name a file is not an installed deployment.

Source card: [`BUG-077`](../../../_backlog/bugs/BUG-077-setup-records-missing-cli.md).

## 可观察断言

- 入口: `bsim setup --home H --profile bizsim --dsh <fake>` with a selected pack layer that has no `scripts/bsim/cli.mjs`.
- 看到: setup exits non-zero before writing `H/bizsim/setup.json` and names the missing or non-file CLI path; a normal layer with a `cli.mjs` file still writes, and doctor still reports `FAIL pack-cli` for a deployment broken after setup.
- 反例: remove the CLI stat from the setup preflight; the new setup test goes red with exit 0 and a written record.

## What Changes

- The setup preflight stats `<installedRoot>/scripts/bsim/cli.mjs` and requires a
  regular file before constructing the record; a missing path or a directory
  fails with the path and the reinstall remedy.
- 明确不做：changing doctor's `pack-cli` check, the profile layout, the install
  command, or the BUG-076 registry write.

## Capabilities

### New Capabilities

- none: `deployment` owns setup verification and the doctor.

### Modified Capabilities

- `deployment`: setup records a CLI only when the installed pack carries it as a
  regular file.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tests/cli/setup.e2e.mjs`.
- Compatibility: a normal install records the same fields; doctor's read-only
  `pack-cli` behavior is unchanged.
- Acceptance: the new setup test is red first; `pnpm test`, `pnpm verify:fast`,
  and `prove-red` for BUG-077.

## Decomposition

- source_issue: `BUG-077-setup-records-missing-cli`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: setup writes a record only for a verified install.
- not_split_because: the missing-CLI stat is the setup preflight itself.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `setup.mjs` preflight after the install checks
- seam: distribution
- bounded question: Does the recorded CLI path name a real file at setup time?
- adjacent contracts: doctor's `pack-cli`, the profile manifest and bundle list.
- evidence seam: `tests/cli/setup.e2e.mjs` with a pack layer missing or holding a directory at `scripts/bsim/cli.mjs`.
- not in scope: doctor's check, registry identity, default-home containment.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the setup preflight in `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`
- discovery entry: `bsim setup`
- earliest capture layer: the setup preflight, before `writeSetup`
