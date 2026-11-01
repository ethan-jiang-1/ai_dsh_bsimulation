# Design

## Context

The artifact is publishable and the profile ownership is honest, but the surface a
new user meets is still written for someone who already has the tarball and knows
`bsim`. A published peer plugin on this host shows the community shape: three
`dsh` commands and a market index the user adds once. The host's market format
requires every listed version to declare `engines.dsh` and installs it as
`name@version`, so an index is only meaningful after the registry has the version.

## Goals / Non-Goals

Goals: everything before the product opens is a `dsh` command; the product's CLI
becomes an optional helper; a market card can be generated from this manifest and
is either true or absent.

Non-goals: publishing, hosting the index, consolidating peers, a settings panel,
any runtime change.

## Decisions

### D-A The index is generated at publish time, never committed ahead

A listed version is a promise that `name@version` resolves on the registry. An
index committed before the publish would show a card that installs nothing.
`checks/gates/release.mjs` therefore accepts an absent file and checks a present
one against the manifest (name, version, `engines.dsh`); `65-release.md` puts
`pnpm market:index --published-at <unix>` immediately after the publish so the
file and the tag land together.

### D-B The generator matches the community card, the test borrows the host's rules

The document carries an inline icon (≤32 KiB, `icon.svg`), declared
`category`/`labels`/`sortKeys`, and an optional `--registry`. Validation stays in
tests, which load the pinned host's `parseMarketIndex` through `tsx`: the
submodule's `lib/` build is untracked, so importing it from shipped code would
break a fresh clone (the same reason change `pack-publish-clean` chose this).

### D-C The docs lead with the host flow and call `bsim setup` optional

The product opens without `bsim`: the page asks for a project folder when
`GET /bizsim/workspace` resolves to null. Making that explicit is a documentation
fix, not a behavior change — `setup` still records the workspace and, for a
dedicated profile, the Lead/Chinese defaults and the confinement row. The
three-command block is asserted by `tests/checks/install-surface.test.mjs`, so the
README and the generated manual cannot drift back to tarball-first.

### D-D `main` now, peers later

Community plugins declare `main`; the host resolves `exports`, but npm and older
resolvers read `main`. The peer list stays at one entry per host package for this
change: replacing it with a single `@deepseek-ai/dsh` peer re-resolves the whole
workspace lockfile (a ten-thousand-line churn) for a declaration `engines.dsh`
already governs. Recorded on the source card as its own item.

## Alternatives

- **Commit `market-index.json` now with the current version.** Would make the
  repository look like the reference but hand Discover a version the registry
  does not have. Rejected on D-A.
- **Point the index at a git source instead of npm.** Installable without a
  publish, but the network here cannot verify the repository's visibility and the
  pinned commit cannot include the index that references it. Rejected as
  unverifiable in this environment; the npm source is the community default.
- **Keep the tarball-first docs and add a note.** The first screen a user reads is
  what sets the habit; a note below a tarball block keeps the wrong first
  impression. Rejected.
- **Collapse peers in this change.** Rejected on D-D (lockfile churn).

## Risks / Trade-offs

- The index is absent until the first publish, so the repository differs from a
  published peer's repository in exactly that file. Mitigation: the generator,
  gate, test, and release step are in place; the file appears with the release.
- Documentation can still outrun the artifact (a registry command before the
  publish). Mitigation: both documents label the registry spec as "once
  published" and keep the local tarball spec beside it.
- `main` pointing at source ESM is fine for this package (no build); a future
  build step would need to update it.

## Migration Plan

1. Regenerate `_dist/安装手册.md` (`pnpm export-dist`) so the tracked manual carries
   the new install section.
2. Existing deployments need nothing: `main` is additive and no runtime file
   changed.
3. After the first publish, run `pnpm market:index --published-at <unix>` and
   commit the file with the release.
