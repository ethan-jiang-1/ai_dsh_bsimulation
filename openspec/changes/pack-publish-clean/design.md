# Design

## Context

Three artifacts describe one release: the manifest (what is installed), the
tarball (what is shipped), and `_dist/安装手册.md` (what a person is told). Today
the first is not publishable, the second has no integrity record, and the third
retypes the first's facts. A fourth artifact — the market index — does not exist,
although it is the only way a third party discovers the plugin.

The host's rules constrain the shape: a market version must declare `engines.dsh`,
and its listed source is npm (`name@version`) or a pinned git commit. The repo's
own rules constrain the rest: `_dist/` may track exactly one file, and the
submodule's build output under `lib/` is not tracked.

## Goals / Non-Goals

Goals: a manifest npm accepts unchanged; a tarball a person can verify with the
file beside it; a manual whose facts cannot drift from the build; a generated
index the pinned host itself accepts.

Non-goals: performing the publish, hosting the index, adding a build step,
changing any runtime behavior or run data.

## Decisions

### D-A `engines.dsh` states a floor (`>=0.2.1-rc.2`)

The market's compatibility judgment reads this range with `includePrerelease` and
without a peer fallback, so a ceiling turns every host minor into "incompatible"
for every user and for the listing. A floor states what we tested from, and
"tested through" moves to `CHANGELOG.md`/README where it can be wrong without
blocking an install. The pack gate still requires the pinned host to be inside the
range.

### D-B The digest lives in the manual, not in a second handoff file

`_dist/` is defined as the tarball plus the one tracked manual; `pnpm verify`
rejects any other tracked file there, and `AGENTS.md` states the same rule. A
`SHA-256` row gives the same verification (compare the file you downloaded with
the line above it) without widening the handoff contract. The gate recomputes the
digest whenever the tarball is present and fails on a mismatch.

### D-C `CHANGELOG.md` belongs to the package, not to `_dist/`

Upgrade notes are part of the artifact a person installs; keeping the file in the
package means it ships in the tarball, is versioned with the code, and needs no
extra handoff file. It is listed in `files` so npm includes it.

### D-D The market generator is dependency-free; the pinned host validates it in tests

`vendor/dsh/packages/util/plugin-market-index/lib/` is build output and is not
tracked by the submodule, so importing it would break a fresh clone. The generator
therefore emits the document with plain Node, and `tests/checks/market-index.test.mjs`
loads the host's **source** through `tsx` and runs `parseMarketIndex` over the
result. The rule set stays the host's; the coupling is in the test, where a missing
source is visible, not in the shipped path.

### D-E No `lib/` build

Every runtime file is runnable ESM and `pnpm add` runs no build for this package,
so a build would add a step without changing what installs. `exports` and `bin`
point at the source; the README says so. If a future dependency needs compilation,
that is a new decision, not a silent addition.

## Alternatives

- **Keep the `<0.3.0` ceiling.** Buys certainty about the host API and costs every
  user an install after each host minor, plus a red card in the market. Rejected on
  the market's own compatibility rule.
- **Publish a separate `SHA256SUMS` file in `_dist/`.** Requires changing the
  one-tracked-file rule in `AGENTS.md`, `docs/guides/65`, and the release gate, for
  a value the manual can carry. Rejected in D-B.
- **Generate the index inside `pnpm export-dist`.** The index needs a publish
  timestamp from the registry, which does not exist before the publish; folding it
  in would either fake the timestamp or force a second `export-dist` after
  publishing. Rejected: a separate step with an explicit `--published-at`.
- **Validate with a copied rule set.** A second implementation of the format would
  drift from the host's. Rejected in D-D.

## Risks / Trade-offs

- A floor admits host versions we have not run. Mitigation: the compatibility
  section of the README and `CHANGELOG.md` name the tested host, and
  `host-boundary`/`pack gate` still require the pinned host inside the range.
- The digest is checked only when the tarball is present, so a fresh clone verifies
  the rows but not the bytes. Mitigation: `pnpm export-dist` writes both together,
  and CI that ships the artifact runs `pnpm verify` after it.
- The index can lag the publish if the human skips step 2. Mitigation: the
  procedure in `65-release.md` is three numbered steps and the generator refuses a
  manifest without `engines.dsh`.

## Migration Plan

1. Manifest changes are metadata only; no reinstall is needed for an existing
   deployment, but its next `dsh plugin add` records a registry spec once published.
2. Regenerate `_dist/` (`pnpm export-dist`) so the tracked manual carries the new
   rows; the release gate fails until it does.
3. Publish and generate the index in the documented order; no code path depends on
   either having happened.
