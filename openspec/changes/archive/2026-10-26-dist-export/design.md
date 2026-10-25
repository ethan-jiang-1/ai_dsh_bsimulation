# Design

## Context

`pnpm pack` already produces a release tarball; `pack-artifact` checks its
shape and `pack-install` installs it. The missing piece is a handoff surface:
where the tarball lives, how a recipient knows its version/baseline, and how
the repository prevents that manual from drifting.

## Goals / Non-Goals

- Goal: one `_dist/` directory with the current tarball and a tracked manual.
- Goal: a generator that writes both and a gate that validates the manual.
- Non-goal: publishing to npm, adding a build, or changing the pack version.
- Non-goal: tracking the tarball or any other generated file.

## Decisions

- **Manual is generated, tarball is ignored.** `_dist/*` is ignored with an
  exception for `_dist/安装手册.md`; the root `*.tgz` rule already covers the
  tarball.
- **Three pinned rows.** The manual's `版本`, `安装包`, and `验证基线` rows are
  compared with `package.json`, its derived tarball name, and
  `vendor/MANIFEST.json#tag`. The date is informational and not gated, so a
  fresh clone can verify without regenerating.
- **Generator reuses the artifact gate.** It runs `checkPackArtifact` before
  packing, so a broken shape cannot be exported.
- **Only the generator cleans `_dist`.** It removes its own tarball and manual,
  leaving unrelated files alone.
- **Gate also checks tracked paths.** `git ls-files _dist` may only contain the
  manual.
- **No manual hand-edit.** Docs tell maintainers to run `pnpm export-dist`.

## Alternatives

- **Hand-written install manual.** Loses because version/tarball/baseline drift
  with no detector.
- **Track the tarball too.** Loses because generated binaries bloat history and
  have no review value; the manual is the human artifact.
- **Add a new gate name.** Loses because `release` already owns version/tag/
  handoff facts; keep the gate count and the same `pnpm verify` surface.

## Risks / Trade-offs

- [Date differs after regeneration] → Not gated; only identity rows are.
- [`_dist` absent on a fresh clone] → The manual is tracked, so it is present;
  the gate fails with a run-`pnpm export-dist` message if it is missing.
- [Tarball name changes with version] → Generator and gate both derive it from
  the manifest; version bump + export is required.
- [Manual includes absolute paths] → The template uses `<DSH_HOME>` and
  `/path/to/...`; no machine path is injected.

## Migration Plan

No pack or case migration. Add the directory/manual; future version changes run
`pnpm export-dist` and commit only the regenerated manual.
