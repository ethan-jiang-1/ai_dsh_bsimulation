# Changelog

All notable changes to `dsh-bizsim-pack`. The version here is the pack version,
the same string as the root mirror, the git tag, and the tarball name.

## 0.4.0 — 2026-11-02

- **Distribution, not a product.** The delivery is described by six axes with one
  owner each (`docs/guides/68-distribution.md`). <!-- term-policy: retirement note --> The two
  retired delivery words are rejected by the `terms` gate. <!-- term-policy: retirement note -->
- **No package `bin`.** The data CLI is invoked by its path inside the installed
  pack (`node <pack>/scripts/bsim/cli.mjs`) or through the run-local resolver,
  which now discovers a pack installed under `DSH_HOME` before `PATH`.
- **`bsim setup` records only.** It no longer installs, creates or edits a
  profile, and it refuses before writing when the pack is not a profile layer.
  `bsim uninstall` deletes only the deployment record; `--legacy-rows` removes
  the four rows 0.3.x wrote, once.
- **Install and uninstall are the host's own.** The generated manual carries the
  ten install sections, the CLI path, the restart requirement and the
  no-command-level-rollback rule; the market index is deferred until a published
  release exists.
- **One data card.** Every persistent fact is one row with owner, authority,
  source, path, scope, readers, writers, rebuildability and retention; the
  six-layer/6+2-plane taxonomies are retired.

## 0.3.0 — 2026-11-01

- **One profile, one workspace.** A run lives at `<workspace>/runs/case-<slug>/`
  inside your project; the Lead session opens on the project and binds the run
  as its effective working directory. `BSIM_CASES`, `--data`, and `casesRoot` are
  removed; `bsim adopt` is the one-way import.
- **Profile ownership is evidence-based.** `bsim setup` treats a profile as
  dedicated only for an explicit `--profile-mode`, a mode already recorded for
  it, or the product name `bizsim`. A shipped `web` profile is left untouched.
- **`bsim uninstall`.** Takes back the rows setup wrote (only while their text is
  unchanged) and the profile's deployment record; runs and sessions are never
  touched.
- **Publishable manifest.** No `private`, `engines.dsh` states a floor
  (`>=0.2.1-rc.2`) instead of a ceiling, and the handoff manual names the
  artifact's SHA-256.
- Web-only: the Desktop `desktop` profile belongs to the Electron application and
  is refused by the install documentation and by `bsim setup`.

## 0.2.0

- Case-root layout (`<home>/../BizSim/cases`) with `BSIM_CASES` / `--data`
  overrides. Superseded by 0.3.0; see `bsim adopt`.

## 0.1.0

- First bundle release: five presets, run scaffold, and the `bsim` CLI.
