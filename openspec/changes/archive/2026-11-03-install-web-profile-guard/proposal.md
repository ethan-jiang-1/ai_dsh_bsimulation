# Proposal: install-web-profile-guard

## Why

Two install-surface defects let a recipient end up with a deployment that looks
healthy and cannot show the product.

`bsim doctor` copies the profile's bundle roster but never asks whether the Web
bundle is in it. A profile initialised by `dsh plugin add` before the profile
exists is created with `@deepseek-ai/dsh-base` only; doctor then passes
`profile`, `profile-bundles`, `pack-selected` and `pack-dependency`, and
`bsim start` opens a host with no BizSim surface.

`bsim setup` decides to create a profile from one file: `profiles/<p>/package.json`.
When the directory exists without that file, it calls
`--from-default-profile web`, and the host replaces the directory. Any files the
user put there are deleted by a command that is documented as "records a
deployment".

## What Changes

- `bsim doctor` gains a `web-surface` check: the profile's `dsh.profile.bundles`
  must contain `@deepseek-ai/dsh-web-app`; otherwise doctor exits non-zero and
  names the consequence (no Web surface).
- `bsim setup` refuses before calling the host when `profiles/<p>/` exists,
  is non-empty, and has no `package.json`; it names the directory and both
  remedies, and leaves the files untouched. An absent or empty directory still
  creates the profile.
- Two negative tests, one per behavior.
- 明确不做：不改变 `dsh plugin add` 先于建 profile 的 host 行为；不自动修复一个
  base-only profile（那是用户的组合）；不引入新的 profile 模式或第二个安装器。

## Capabilities

### New Capabilities

- none: `deployment` already owns setup and doctor.

### Modified Capabilities

- `deployment`: two ADDED requirements under its existing owner — doctor reports a
  profile without a Web surface, and setup refuses to replace a directory that is
  not a profile. No existing requirement text changes.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `tests/cli/*.test.mjs`, `docs/spec-trace.md`.
- Compatibility: a base-only profile that used to pass doctor now fails, which is
  the point; no data or run-state change. `setup` on a clean home is unchanged.
- Acceptance: the two negative tests plus `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-11-03-install-profile-not-a-web-profile`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: two guards around one judgement — "what counts as a usable
  profile" — in the two commands that make it.
- not_split_because: doctor and setup would otherwise disagree about the same
  profile, which is the defect being fixed.
- landing_order: install-web-profile-guard

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md`
- seam: distribution
- bounded question: which check makes a profile usable as a Web deployment, and
  who refuses a directory that is not one?
- adjacent contracts: `distribution` (install shapes), `host-boundary` (the pack
  stays a guest)
- evidence seam: `tests/cli/lifecycle.test.mjs` (doctor), `tests/cli/setup.test.mjs`
  (the refusal), both negative
- not in scope: repairing a base-only profile, changing host defaults
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `docs/guides/68-distribution.md` → the App surface row
- earliest capture layer: `bsim doctor`'s `web-surface` line
