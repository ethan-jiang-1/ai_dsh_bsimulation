# Proposal: dist-export

## Why

The tarball is tested, but a person outside the repo has no single handoff
directory and no generated install manual. The sibling project's `_dist/`
pattern solves both: one directory with the current tarball and a tracked
manual, generated from the manifest and pinned host tag.

## What Changes

- Add `_dist/` with a generated `安装手册.md` (tracked) and the tarball
  (ignored). Only the manual may be tracked.
- Add `pnpm export-dist`: verify the artifact shape, `pnpm pack` into `_dist/`,
  and generate the manual with version, tarball name, date, and DSH baseline.
- Extend the `release` gate: the manual version/tarball/baseline rows must match
  `packages/bizsim-pack/package.json` and `vendor/MANIFEST.json`; a tracked file
  under `_dist/` other than the manual fails.
- Document the handoff directory in the release guide, README, AGENTS, and
  docs index.
- 明确不做：npm publish, a `lib/` build, a second version source, or hand-editing
  the generated manual.

## Capabilities

### New Capabilities

- none: `distribution` owns the release artifact and install surface.

### Modified Capabilities

- `distribution`: the repository exposes one generated handoff directory whose
  tracked install manual is validated against the package and host pin.

## Impact

- Owner files: `checks/release/export-dist.mjs`, `_dist/安装手册.md`,
  `checks/gates/release.mjs`, `.gitignore`, `package.json`,
  release/README AGENTS docs.
- Compatibility: no pack/runtime change; source-mode and tarball stay.
- Acceptance: `pnpm export-dist` produces the tarball + manual; `pnpm verify`
  rejects a drifted manual or an extra tracked `_dist` file.

## Decomposition

- source_issue: `2026-10-26-dist-export`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: generator, manual, ignore rule, and gate are one handoff
  contract.
- not_split_because: a manual without a gate drifts; a gate without a generator
  cannot be maintained; the export directory is one surface.
- landing_order: generator -> manual -> ignore/gate -> docs.

## Change Focus

- primary owner: `checks/release/export-dist.mjs`
- seam: distribution
- bounded question: can a person receive one directory with a trustworthy
  tarball and a manual whose identity matches the package?
- adjacent contracts: `distribution`, `release` gate, `pack-artifact`
- evidence seam: `pnpm export-dist` + `pnpm verify` manual rows
- not in scope: npm, build output, install-gate behavior
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/distribution/spec.md`
- discovery entry: `_dist/安装手册.md` + `README` quick start
- earliest capture layer: `pnpm export-dist` + `release` gate
