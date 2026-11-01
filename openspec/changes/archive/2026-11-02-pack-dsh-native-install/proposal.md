# Proposal: pack-dsh-native-install

## Why

Everything a user touches before the product opens still looks like a
developer checkout: the manual's install section starts from "the absolute path
of this tarball" and then asks for `bsim setup`, so the product's own CLI appears
to be a required install step. There is no market entry, so nobody can discover
the plugin the way DSH's own market works, and the manifest lacks the `main`
field every published community plugin declares.

A published peer plugin on the same host shows the shape users already know:
create a profile from the shipped `web` template, `dsh plugin --profile … add
<name>@<version>`, `dsh --profile …` — three commands, no product CLI — plus a
repository-root `market-index.json` that a person adds once as an index source in
Discover.

## What Changes

- The pack README and the generated manual lead with those three host commands;
  the tarball spec is one option among registry/git/local, and `bsim setup` is
  documented as **optional** (it records the workspace; the page asks instead).
- Both documents gain the Discover steps (enable the custom-market bundle → add
  this repository's `market-index.json` URL → search and install).
- `checks/release/market-index.mjs` gains an inline `icon`, declared
  `metadata.category/labels/sortKeys`, a `--registry` value, and a default output
  of the repository-root `market-index.json`; `pnpm market:index` runs it.
- The release gate and a test keep a committed index honest: when the file
  exists it must list the manifest's current version with the same `engines.dsh`.
- The manifest gains `main`; the pack gate asserts it.
- 明确不做：the real `npm publish` and hosting the index; collapsing the
  per-package DSH peers (it re-resolves the workspace lockfile — recorded on the
  card as a separate item); an in-product settings panel.

## Capabilities

### New Capabilities

- none: `distribution` owns the artifact, its install surface, and its listing.

### Modified Capabilities

- `distribution`: the install surface is the host's own three-command flow, and a
  repository-root market index may exist only while it matches the manifest.

## Impact

- Owner files: `packages/bizsim-pack/README.md`, `packages/bizsim-pack/package.json`
  (`main`), `checks/release/market-index.mjs`, `checks/release/export-dist.mjs`
  (manual template), `checks/gates/pack.mjs`, `checks/gates/release.mjs`,
  `docs/guides/65-release.md`, `_dist/安装手册.md` (generated),
  `tests/checks/market-index.test.mjs`, new `tests/checks/install-surface.test.mjs`.
- Compatibility: documentation-only for existing deployments; `main` is additive;
  no runtime file changes.
- Acceptance: README and manual open with the three host commands and mark setup
  optional (tested); a committed index validates with the pinned host parser and
  matches the manifest or fails `pnpm verify`.

## Decomposition

- source_issue: `2026-11-02-dsh-native-install`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: install, discovery, and manifest shape are one external
  contract; a partial landing would document a path the artifact does not offer.
- not_split_because: the three items share one criterion — outsiders see only
  DSH's own habits — and splitting them lets the docs run ahead of the artifact.
- landing_order: pack-dsh-native-install

## Change Focus

- primary owner: `openspec/specs/distribution/spec.md`
- seam: distribution
- bounded question: does everything a user does before the product opens match
  the host's own habit — and is the market entry a promise the artifact can keep?
- adjacent contracts: `deployment` (setup is optional, not required), the host's
  plugin-market index format
- evidence seam: `tests/checks/install-surface.test.mjs` (doc contract),
  `tests/checks/market-index.test.mjs` (host parser), `pnpm verify` gates
- not in scope: publishing, index hosting, peer consolidation, settings UI
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/distribution/spec.md`
- discovery entry: `packages/bizsim-pack/README.md`
- earliest capture layer: README + the generated manual
