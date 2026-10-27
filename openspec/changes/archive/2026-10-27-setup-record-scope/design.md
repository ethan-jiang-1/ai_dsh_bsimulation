# Design

## Context

`env.mjs` owns `setupPath(home)`, `readSetup(home)`, and `profileDir`. `setup`
reads the home-level record to detect a previous dedicated/shared mode and
writes one record. `doctor` reads the same record and reports `setup-profile`
when the selected profile differs. The record contains absolute paths (`home`,
`casesRoot`, `binDir`, `dsh`) and the installed pack identity.

## Goals / Non-Goals

- Goal: two profiles in one home keep two independent records.
- Goal: a schema-1 record remains readable by doctor and is upgraded on the
  next setup/clean write.
- Goal: `clean --profile` removes exactly one entry.
- Non-goal: changing the profile composition or moving the home.
- Non-goal: encrypting or redacting the record; it contains paths, not secrets.

## Decisions

- **One file, a profiles map.** Keep `$DSH_HOME/bizsim/setup.json`; schema 2 is
  `{schema: 2, profiles: {<profile>: record}}`. One file is easier to audit and
  clean than a directory of records, and the path is already documented.
- **Schema 1 is a single implicit profile.** `readSetup(home, profile)` returns
  the record when its `profile` matches or when no profile is requested; a
  different profile gets `null` and doctor names the legacy record instead of
  using it.
- **Writes merge.** `writeSetup(home, record)` reads the file, converts schema 1
  to `{profiles: {<old.profile>: old}}`, sets `profiles[record.profile]`, and
  writes atomically with mode 0600. A malformed file is an error, not a silent
  reset.
- **`setup` reads only its profile.** `existingSetup(home, profile)` feeds mode
  detection; a missing entry means a fresh mode decision. The old schema-1
  special case (`profile === existing.profile`) is preserved by the reader.
- **`doctor` is explicit.** It resolves the selected profile; a schema-1 record
  for another profile yields `setup-profile` with the legacy path; a schema-2
  missing entry yields `setup-record` (warning, not a crash).
- **`clean` selects by profile.** `--profile` removes one entry and rewrites
  the registry; without it, the whole file and the empty directory are removed.
  Both require `--yes`.

## Alternatives

- **One file per profile under `bizsim/profiles/`.** More filesystem surface and
  more cleanup paths; the registry is a single atomic write.
- **Keep the home-level record and add a `profiles` array.** Two shapes at once;
  the reader would still have to guess which entry is current.
- **Rewrite schema 1 immediately on read.** A read command would write, which
  contradicts the read-only doctor and the data card; upgrade only on a write.

## Risks / Trade-offs

- [A schema-1 record is read by an older bsim after a schema-2 write] → The
  older version sees `schema: 2` and reports `unsupported schema`, an
  actionable failure; no silent misinterpretation.
- [A registry write loses another profile's entry] → The merge is read-modify-
  write under the same atomic file; a malformed file fails before writing.
- [`clean --profile` leaves the file with one entry] → That is intended; the
  remaining profile keeps working.
- [Tests read the old top-level fields] → Update them to the registry reader;
  the schema-1 compatibility test keeps the old fixture.

## Migration Plan

No forced migration. A schema-1 record stays readable. The next `setup` or
`clean` writes schema 2 with the old record under its profile. `doctor` on a
schema-1 record continues to pass when the selected profile matches.
