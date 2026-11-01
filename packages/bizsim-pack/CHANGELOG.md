# Changelog

All notable changes to `dsh-bizsim-pack`. The version here is the pack version,
the same string as the root mirror, the git tag, and the tarball name.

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
