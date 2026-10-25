# Proposal: standalone-workspace-home

## Why

A live standalone test on 2026-10-25 showed DSH's first-use workspace at
`~/Documents/deepseek-harness/default-workspace` while the standalone case root
was a separate directory. The page turn ran in the default workspace, outside
the home chosen by `bsim setup`. A standalone environment should own its data.

## What Changes

- `bsim setup` writes a `workspace-controller` profile patch row with
  `documentsDirectory: "<home>/workspace-documents"` when no such row exists,
  creates the directory, and records it in `setup.json`.
- `bsim doctor` checks the configured documents directory is writable.
- The standalone guide and pack README explain that the first-use workspace is
  now under the home, while opening a case still uses the workspace control.
- 明确不做：auto-registering a case as a workspace, overriding a user-authored
  `workspace-controller` row, moving an existing default workspace, and a
  second workspace registry.

## Capabilities

### New Capabilities

- none: `deployment` owns the standalone home/profile contract.

### Modified Capabilities

- `deployment`: setup confines DSH's first-use workspace documents directory to
  the standalone home and doctor verifies it.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`,
  `doctor.mjs`, `packages/bizsim-pack/README.md`,
  `docs/guides/66-standalone.md`, `tests/cli/setup.test.mjs`.
- Compatibility: existing profiles keep their current default; only a new or
  adopted setup writes the row. No host edit.
- Acceptance: `--dump-config` shows the documents directory; doctor passes a
  clean setup; a fresh page writes its default workspace under the home.

## Decomposition

- source_issue: `2026-10-25-standalone-workspace-home`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one configuration-and-doctor contract; the profile row, the
  directory, and the doctor check land together.
- not_split_because: a row without a directory check can point at a dead path,
  and a directory without the row does not change DSH's default.
- landing_order: setup row -> doctor check -> docs -> clean-profile observation.

## Change Focus

- primary owner: `scripts/bsim/commands/setup.mjs`
- seam: config
- bounded question: does a standalone profile's first-use workspace stay inside
  the home the user chose?
- adjacent contracts: `deployment`, `distribution` profile install
- evidence seam: a fresh `bsim setup` + `--dump-config` + page default path
- not in scope: auto-opening a case, a custom workspace registry, migrations
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `bsim setup` / `bsim doctor`
- earliest capture layer: profile `cordis.patch.yml`
