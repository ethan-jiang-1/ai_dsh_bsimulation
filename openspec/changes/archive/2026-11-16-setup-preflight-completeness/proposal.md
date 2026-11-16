# Proposal: setup-preflight-completeness

## Why

`bsim setup` and `bsim doctor` still disagree about what an installed deployment
is:

- a profile can carry the pack and CLI but no `presets/<role>/skills/**`; setup
  writes the record and doctor fails `skill-root`
  ([`BUG-085`](../../../_backlog/bugs/BUG-085-setup-accepts-missing-presets.md));
- a profile can list the pack in `dsh.profile.bundles` but omit the
  `dependencies` entry; setup writes the record and doctor fails
  `pack-dependency`
  ([`BUG-086`](../../../_backlog/bugs/BUG-086-setup-accepts-missing-dependency.md)).

Both are one contract: setup records only a deployment the read-only validator
accepts. The setup preflight still checks only the manifest, identity, bundle
list, and CLI file.

## 可观察断言

- 入口: `bsim setup` against a profile with a valid pack and CLI but no preset skills, or with the pack missing from `dependencies`.
- 看到: setup exits non-zero before writing the record and names the empty preset root or the missing dependency; a normal install still writes.
- 反例: remove either preflight; the new setup cases go red.

## What Changes

- Extract the doctor's preset-skill check into one shared `skillRootCheck`
  helper in `scripts/bsim/env.mjs`; doctor and setup call the same rule.
- The setup preflight also checks the profile manifest's `dependencies` for
  `dsh-bizsim-pack` and the installed preset skill root before writing.
- `tests/cli/setup.e2e.mjs`'s fixture learns `dependency` and `presets` options;
  two red-first cases cover the missing dependency and the missing/empty preset
  skill root.
- 明确不做：changing doctor's check levels/messages, the install command, the
  CLI preflight from BUG-077, or the home boundary.

## Capabilities

### New Capabilities

- none: `deployment` owns setup verification and the doctor.

### Modified Capabilities

- `deployment`: setup verifies the profile dependency and the preset skill root
  before writing the record.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `tests/cli/setup.e2e.mjs`.
- Compatibility: a normal install still writes the same record; doctor keeps its
  read-only skill-root and dependency checks for an already-recorded deployment.
- Acceptance: the two new setup cases are red first; `pnpm test`,
  `pnpm verify:fast`, and `prove-red` for BUG-085 and BUG-086.

## Decomposition

- source_issue: `BUG-085-setup-accepts-missing-presets`
- change_count: 1
- this_change: none
- carried_issues: `BUG-086-setup-accepts-missing-dependency`
- why_this_many: one contract: setup records only a deployment doctor accepts.
- not_split_because: both missing checks are the same setup preflight and should stay one owner.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: the setup preflight in `scripts/bsim/commands/setup.mjs`; `skillRootCheck` in `scripts/bsim/env.mjs`
- seam: distribution
- bounded question: Does setup verify every deployment fact doctor requires before it writes the record?
- adjacent contracts: doctor's `pack-dependency` and `skill-root`, the CLI preflight, the profile manifest.
- evidence seam: `tests/cli/setup.e2e.mjs` with a missing dependency and missing/empty preset skills.
- not in scope: doctor's levels/messages, installing the pack, home boundaries.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the setup preflight and `skillRootCheck` in `scripts/bsim/env.mjs`
- discovery entry: `bsim setup`
- earliest capture layer: the setup preflight before `writeSetup`
