# Design

## Context

The setup preflight checks `dsh.profile.bundles`, the installed manifest, and
the installed identity, then constructs `cli = path.join(installedRoot,
'scripts', 'bsim', 'cli.mjs')` and records it without a stat. Doctor separately
checks `isFile(cli)`, so a missing file (or a directory with that name) passes
setup and fails doctor.

## Goals / Non-Goals

Goals: setup fails before writing when the CLI path is not a regular file, and
names the path and the remedy. Non-goals: changing doctor, installing the pack,
or validating the CLI's shebang/permissions.

## Decisions

1. **Stat the CLI before building the record.** After the existing identity and
   bundle checks, `fs.statSync(cli)` must succeed and `isFile()` must be true.
   Both the `ENOENT` case and a directory at the same path fail the same way.
2. **Name the path and the remedy.** The error carries the full CLI path and
   says to reinstall the pack in the profile, matching the existing "not a
   profile layer" message style.
3. **Do not duplicate doctor's check.** Doctor keeps its read-only `pack-cli`
   check for a deployment that breaks after setup.

## Alternatives

- **Let doctor catch it** (lost): setup would still claim success and write a
  record; the two commands would keep disagreeing.
- **Check only the installed manifest** (lost): the reported case has a valid
  manifest and no CLI, so the missing check is the CLI itself.
- **Check the current pack instead of the installed layer** (lost): setup records
  what the profile will run, not the checkout it was invoked from.

## Risks / Trade-offs

- A CLI that becomes missing between the stat and the record is still possible;
  the record is written and doctor reports it. The preflight closes the reported
  window without turning setup into a long-running install.
- A package that ships the CLI through a symlink is accepted when `statSync`
  resolves to a file; that is the same rule doctor applies.

## Migration Plan

No data migration. A deployment already recorded with a broken CLI keeps its
record; doctor reports `FAIL pack-cli` and rerunning setup refuses until the
profile is repaired.
