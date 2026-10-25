# Proposal: pack-distribution

## Why

The pack is only exercised through a development `link:` install. Its
`dsh-bizsim-pack-0.1.0.tgz` is stale, the pack README contradicts the manifest
about the client bundle, and `pnpm verify` cannot tell whether the release
artifact installs. The trigger is the 2026-10-25 closeout review: another person
must be able to receive one artifact and prove what it installed.

## What Changes

- The pack manifest declares `engines.dsh`, `license`, `repository`, and a
  publish-ready `files` surface; `dsh.compatibility.dshReleases` is removed as a
  second compatibility source.
- A release-artifact check packs the current tree to a temporary tarball,
  rejects case/runtime residue and undeclared files, and asserts the client,
  cockpit, HITL, presets, workspace, and CLI are present.
- A keyless clean-profile smoke installs that tarball into a temporary
  `DSH_HOME`, composes the profile with `--dump-config`, and asserts the BizSim
  rows.
- `bsim doctor --profile <p>` reports profile readiness, including the
  one-of-two Agent Teams composition, pack version, and missing rows.
- Install, upgrade, and uninstall are documented; the stale local tarball is
  removed.
- 明确不做：npm publish, a `lib/` build, a plugin-market listing, multi-tenant
  Web, and auto-detection inside `dsh plugin add`.

## Capabilities

### New Capabilities

- `distribution`: artifact metadata, reproducible release surface, clean-profile
  install, and profile coexistence.

### Modified Capabilities

- none: no existing capability owns packaging or installation.

## Impact

- Owner files: `packages/bizsim-pack/package.json`,
  `packages/bizsim-pack/README.md`, `checks/gates/pack.mjs`,
  `checks/gates/release.mjs`, `checks/release/*`, `scripts/bsim/commands/*`,
  `docs/guides/65-release.md`, `docs/guides/62-plugin-authoring.md`.
- Compatibility: `engines.dsh` follows the pinned host `dsh-v0.2.1-rc.2`; the
  pack stays source-mode and version `0.1.0`.
- Acceptance: `pnpm verify` includes the artifact gate; a keyless clean-profile
  test installs the tarball; `bsim doctor` names a clean and a conflicting
  profile.

## Decomposition

- source_issue: `2026-10-25-pack-distribution-contract`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one artifact-and-install contract; metadata, tarball, smoke,
  and doctor are the same acceptance surface.
- not_split_because: a tarball that installs but changes a foreign profile is
  not a valid distribution.
- landing_order: metadata -> artifact gate -> clean-profile smoke -> doctor ->
  docs.

## Change Focus

- primary owner: `packages/bizsim-pack/package.json` + `checks` release surface
- seam: distribution
- bounded question: can one tarball be installed, recognized, and removed
  without a development checkout?
- adjacent contracts: `host-boundary` (host compatibility), `run-gates` (not
  touched), `deployment` (standalone bootstrap)
- evidence seam: `checks/release/*` + a temporary `DSH_HOME` profile
- not in scope: npm registry publication, a build to `lib/`, shared Web
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/distribution/spec.md`
- discovery entry: `pnpm verify` + `docs/guides/65-release.md`
- earliest capture layer: `checks/gates/pack.mjs` + release smoke
