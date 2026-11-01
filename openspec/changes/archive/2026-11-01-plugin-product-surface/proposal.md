# Proposal: plugin-product-surface

## Why

The runtime now has the right session identity and path/provenance contract, but
the product surface still tells the old story. `README` and the generated
`_dist/安装手册.md` described the pack as a "product profile" while the pack
README and data card still taught a global case root. `bsim setup` installed the
pack but did not assert that it became a profile layer; `doctor` reported paths
but not the full roster/row picture; the manual was a template literal whose
version row was gated but whose install surface was not. The pack is private and
not published, so the manual cannot honestly claim the in-app Plugins page.

This change makes the product surface match the product: the profile is the
launch composition, the install surface is stated honestly, and the manual,
README, data card, and pack vocabulary describe one model. It is the last of
three changes; no new runtime behavior.

## What Changes

- `bsim setup` reads back `dsh.profile.bundles` after install and fails if the
  pack did not become a profile layer; it never resets an existing profile and
  never writes `--profile desktop`.
- `bsim doctor` reports the profile dependency/roster/installed identity, the
  workspace and run set, and the existing readiness checks; it does not claim a
  layer it cannot read back.
- The generated `_dist/安装手册.md` and `README` state the product model, the
  current tarball/self-hosted install surface (the Plugins page/Desktop path is
  explicitly unavailable until the pack is published), workspace resolution,
  first-run, data ownership, upgrade/uninstall, and troubleshooting. The manual
  still has the version/package/baseline rows the release gate checks.
- The data card, glossary, architecture, guides, and pack README use workspace /
  run set / run bundle; the old case-root and `runs/`-as-workspace language is
  removed. The pack's `workspace/` asset directory is renamed `scaffold/` and
  every path/code/test/doc reference follows.
- 明确不做：a new runtime/launcher; publishing to npm in this change; changing
  the run protocol/gate/PEV semantics; retaining `BSIM_CASES`/`--data`/`casesRoot`
  compatibility.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `deployment`: the product profile is the launch composition and setup/doctor
  read it back.
- `distribution`: the handoff manual and docs state the actual install surfaces
  and the plugin-product model.

## Impact

- Owner files: `scripts/bsim/commands/setup.mjs`, `doctor.mjs`,
  `checks/release/export-dist.mjs`, `README.md`, `packages/bizsim-pack/README.md`,
  `docs/**`, `packages/bizsim-pack/workspace/` → `scaffold/`, package manifests,
  `checks/gates/workspace.mjs`, `src/lib/pack-id.mjs`, `src/lib/init.mjs`.
- Compatibility: 0.3.0; the old case-root flags are removed. The pack rename
  changes `assetsDigest`, so in-flight runs need `bsim accept-pack`.
- Acceptance: `pnpm export-dist`; a clean-home `bsim setup --workspace` whose
  roster contains the pack; `bsim doctor`; `pnpm verify` + `pnpm test`; no
  `--profile desktop` and no "Plugins page available" claim.

## Decomposition

- source_issue: `2026-11-01-plugin-as-product`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the launch surface, the path/provenance contract, and the
  product/install/docs surface are independently observable and revertible.
  This change is deployment + distribution, within the two-capability ceiling.
- not_split_because: the README, manual, data card and pack rename have no
  behavior delta of their own; they are the product surface of the same model.
- landing_order: `workspace-session-identity` → `workspace-path-provenance` →
  `plugin-product-surface`

## Change Focus

- primary owner: deployment + distribution
- seam: distribution
- bounded question: what does the product say it is, how is it installed, and
  which profile/rows does setup/doctor read back?
- adjacent contracts: session identity (change 1); path/provenance (change 2)
- evidence seam: `pnpm export-dist` + clean-home setup/doctor + docs gates
- not in scope: npm publication; page/real-model evidence; run protocol
- triggered policies: openspec/policies/evidence-and-claims.md,
  openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the product surface (README, `_dist`, pack README, data card,
  scaffold rename) and the setup/doctor profile read-back.
- discovery entry: `README.md`, `_dist/安装手册.md`,
  `docs/design/80-case-data.md`, `docs/CONTEXT.md`
- earliest capture layer: docs gates + clean-home install smoke.
