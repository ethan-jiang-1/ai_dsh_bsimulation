# Proposal: pack-publish-clean

## Why

The pack is a bundle that can be installed from a local tarball, but it is not a
package anyone can publish, verify, or find. `packages/bizsim-pack/package.json`
still says `"private": true`, its `description` is developer prose, it has no
`author` or `keywords`, its `bin` path carries the `./` npm rewrites on publish,
and `engines.dsh` ends at `<0.3.0` — so the next host minor would make every
install reject while the plugin market evaluates exactly that range. The handoff
manual carries no way to check that the tarball someone downloaded is ours, and
its facts (version, tarball, profile, port, baseline) are typed into a 180-line
template, so a release can ship a manual that describes a different build. There
is also no market index: a third-party plugin is discovered only through a
format-1 index document, and nothing in the repo can produce or validate one.

## What Changes

- The pack manifest becomes publish-clean: no `private`, an `author`, `keywords`,
  a user-facing `description`, an npm-style `bin` path, `CHANGELOG.md` shipped in
  the tarball, and `engines.dsh: ">=0.2.1-rc.2"` (a floor, never a ceiling).
- The generated manual gains a `SHA-256` row for the tarball beside it, and every
  release fact is rendered from `checks/release/manual-facts.mjs` instead of being
  retyped; `pnpm verify` checks the digest when the tarball is present.
- New `checks/release/market-index.mjs` builds a format-1 index for one published
  version from the manifest and locale metadata, refusing a manifest without
  `engines.dsh`; the pinned host's own `parseMarketIndex` validates the result in
  tests.
- The pack README opens with the seven-question plugin card.
- 明确不做：the actual `npm publish` and hosting the index (a human step with
  registry credentials); a `lib/` build (runtime files are already runnable ESM);
  new distribution forms; any behavior change to runs, presets, or setup.

## Capabilities

### New Capabilities

- none: `distribution` already owns the artifact, host compatibility, and install
  surface.

### Modified Capabilities

- `distribution`: the manifest is publishable with a floor-only host range, the
  handoff names the artifact digest and derives its facts from one source, and a
  published version yields a valid market index.

## Impact

- Owner files: `packages/bizsim-pack/package.json`, new
  `packages/bizsim-pack/CHANGELOG.md`, `packages/bizsim-pack/README.md`,
  `checks/release/manual-facts.mjs` (new), `checks/release/export-dist.mjs`,
  `checks/release/market-index.mjs` (new), `checks/gates/release.mjs`,
  `docs/guides/65-release.md`, `docs/guides/67-dsh-pack-conformance.md`,
  `docs/spec-trace.md`, `_dist/安装手册.md` (generated).
- Compatibility: a floor-only `engines.dsh` admits every host at or above the pin;
  the manual's new row is additive; no runtime file changes.
- Acceptance: `npm publish --dry-run` reports no corrections; the generated index
  validates with the pinned host parser and resolves to `name@version`;
  `tests/checks/manual-facts.test.mjs` fails when the manual stops repeating a
  fact; `pnpm verify` and `pnpm test` stay green.

## Decomposition

- source_issue: `2026-11-01-plugin-lifecycle-release`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: the issue splits once — change 1 owns profile ownership behavior
  (`deployment`), this one owns the artifact and its publishing metadata
  (`distribution`). They share no implementation and land independently.
- not_split_because: manifest metadata, artifact integrity, and the market index
  are one contract: a version that cannot be verified or listed is not published,
  and an index is meaningless without a publishable manifest. Splitting them
  leaves half a publishing story.
- landing_order: pack-profile-ownership -> pack-publish-clean

## Change Focus

- primary owner: `openspec/specs/distribution/spec.md`
- seam: distribution
- bounded question: can this artifact be published, verified, and discovered
  without inventing anything outside the DSH contract?
- adjacent contracts: `deployment` (setup reads the same manifest), `host-boundary`
  (floor-only host range)
- evidence seam: `npm publish --dry-run`, `pnpm export-dist` + release gate,
  `tests/checks/market-index.test.mjs` against the pinned host parser
- not in scope: the publish itself, index hosting, a build step
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/distribution/spec.md`
- discovery entry: `docs/guides/65-release.md`
- earliest capture layer: `packages/bizsim-pack/package.json` and `_dist/安装手册.md`
