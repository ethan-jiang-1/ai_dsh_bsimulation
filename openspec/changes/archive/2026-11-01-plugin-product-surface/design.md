# Design

## Context

Change 1 fixed the session identity and change 2 the path/provenance. The
product surface still carries the old model: `README` called the profile
"disposable" and only showed CLI install; the manual had no Plugins-page
statement; the pack README and data card described a global case root; the
pack's asset directory is still named `workspace/`, the same word as the user's
project. The pack is private/not published, so the in-app Plugins page is not
available in this release.

## Goals / Non-Goals

- Goal: one launch composition, one install surface statement, one data card.
- Goal: `bsim setup` proves the pack became a profile layer; `doctor` reads it
  back; `bsim start` remains a thin bootstrap.
- Goal: README + generated manual + pack README agree; the manual is generated
  and its required rows are gated.
- Goal: rename the pack asset directory to `scaffold/` so it cannot be confused
  with a user workspace.
- Non-goal: npm publication; page/real-model evidence; run protocol changes.

## Decisions

1. **Profile is the launch composition, not disposable.** `bsim setup` creates
   or repairs base + web-app + pack, adds the defaults only for a dedicated
   profile, and records the workspace. It reads `dsh.profile.bundles` after
   install and fails if the pack is absent.
2. **Install surface is stated honestly.** This release is tarball/self-hosted.
   README/manual say the in-app Plugins page/Desktop path is unavailable until
   the pack is published, and CLI `--profile` is web/headless/sdk only.
3. **One data card.** Pack (read-only), profile (user-owned), workspace (user
   project; product writes only `runs/`), run bundle (state + artifacts), setup
   record, session log. `runs/.bizsim.json`/`INDEX.md`/`.archive`/`.gitignore`
   are run-set bookkeeping.
4. **Rename `workspace/` to `scaffold/`.** It is run-template assets, not a
   workspace. `assetsDigest` changes; `run_schema_version` does not; in-flight
   runs need `bsim accept-pack`.
5. **Manual from facts.** `pnpm export-dist` computes the version, tarball name
   and baseline from the manifest/vendor pin; the release gate checks those
   rows. README/manual commands are checked by a doc contract.
6. **No false claims.** The manual states that page/model evidence is not
   collected in this environment; no "Plugins page available" claim.

## Alternatives

- **Keep the profile "disposable"**: the first command then resets a live
  profile and the product has no launch composition. Rejected.
- **Claim the Plugins page**: requires a registry publication that has not
  happened. Rejected as dishonest.
- **Keep `workspace/`**: the term collision keeps producing wrong docs/tests.
  Rejected.
- **Hand-edit `_dist/安装手册.md`**: the release gate pins it; one generator is
  the owner. Rejected.

## Risks / Trade-offs

- [Rename changes assetsDigest] → `accept-pack` path in the manual; schema stays.
- [README/manual drift] → `pnpm export-dist` regeneration + doc contracts.
- [Pack not publishable] → explicit tarball/self-hosted limitation; no false
  Plugins-page sentence.
- [Docs sweep is large] → group by source of truth; terminology gate catches
  old terms.

## Migration Plan

0.3.0 breaking: remove the old case-root flags and rename the pack asset
directory. Old runs are copied with `bsim adopt`; in-flight runs accept the new
pack with `bsim accept-pack`. Rollback is the previous tarball; data stays.
