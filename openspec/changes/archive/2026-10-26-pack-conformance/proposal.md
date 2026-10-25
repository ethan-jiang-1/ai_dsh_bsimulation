# Proposal: pack-conformance

## Why

DSH FAQ 24 defines the publish and data-plane quality lines: bundle-only
distribution, preset rows, `engines.dsh`, bundled read-only assets, and no data
in the package. The pack already follows the core contract, but it is missing
display metadata, uses the legacy-looking `agent.cordis.yml` name for bundle
patch files, registers package skills as `customSkillDirs` rather than
`bundledSkillDir`, and its README does not state its data planes.

## What Changes

- Add `icon.svg` and root `locale/{en,zh}.json` with `meta.title`/`description`;
  expose `./locale/*.json`, include them in `files`, and check them in the pack
  and artifact gates.
- Rename `presets/<role>/agent.cordis.yml` to `preset.patch.yml`; update
  `dsh.bundle.patch`, tests, and docs. Content and row ids do not change.
- Switch the five preset skill rows from `customSkillDirs` to
  `bundledSkillDir`, so package skills carry bundled ownership/trust.
- Add `## Data` and `## Compatibility` to the pack README, including the
  deliberate `bsim`/`bin/bsim`/manual/`setup.json` boundaries.
- Add a pack directory hash diff to the install smoke; setup/init must not write
  into the installed/source pack.
- 明确不做：splitting out the `bsim` CLI, removing case-local `bin/bsim`,
  stopping the copied run manual/reference, moving `setup.json` to a storage
  domain, or adding a `lib/` build. Those are product-shape decisions, not this
  metadata/layout cleanup.

## Capabilities

### New Capabilities

- none: this is a metadata/layout/docs conformance cleanup with `skip_specs`;
  the observable skill catalog and install path are covered by existing
  `distribution`/`deployment` requirements and tests.

### Modified Capabilities

- none: no requirement-level behavior is added or changed.

## Impact

- Owner files: `packages/bizsim-pack/package.json`, `icon.svg`, `locale/*.json`,
  `presets/*/preset.patch.yml`, `checks/gates/pack.mjs`,
  `checks/release/artifact.mjs`, `checks/release/profile-smoke.mjs`,
  `tests/contracts/presets.test.mjs`, pack README, authoring docs.
- Compatibility: same `engines.dsh`/peers; source-mode and tarball form unchanged.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check`; a real turn
  loads `intake` from the installed pack's bundled skill root.

## Decomposition

- source_issue: `2026-10-26-pack-dsh-conformance`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one conformance cleanup; metadata, preset layout, skill
  ownership, docs, and the no-write check share one verification pass.
- not_split_because: metadata alone would leave the legacy-looking preset names
  and custom skill ownership; a separate spec change would be larger than the
  observable behavior being clarified.
- landing_order: icon/locale -> preset rename -> bundled skills -> README ->
  no-write diff.

## Change Focus

- primary owner: `packages/bizsim-pack/package.json` + preset patch files
- seam: distribution
- bounded question: can the pack meet DSH's publish/data quality lines without
  changing its deliberate standalone product shape?
- adjacent contracts: `distribution` (artifact metadata), `deployment`
  (standalone setup), `host-boundary` (public package surface)
- evidence seam: `pack`/`artifact` gates plus a real bundled-skill turn
- not in scope: CLI split, case wrapper removal, copied-manual removal,
  `setup.json` migration, `lib/` build
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/distribution/spec.md` (existing quality lines)
- discovery entry: `pnpm verify` + pack README Data/Compatibility
- earliest capture layer: `checks/gates/pack.mjs` + preset tests
