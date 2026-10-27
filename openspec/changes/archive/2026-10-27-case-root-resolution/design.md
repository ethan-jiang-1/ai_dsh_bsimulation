# Design

## Context

`runsRootOf` in `commands/runs.mjs` resolves a positional root, then
`BSIM_CASES`, then `./runs`. `setup` writes `casesRoot` into the setup record.
`init.mjs` has `assertRunLocation`, which refuses the pack and the profiles
tree but not the session, `bizsim`, or workspace-documents roots. `index` has a
second, similar guard for its output.

## Goals / Non-Goals

- Goal: after setup, a shell without `BSIM_CASES` finds the configured root.
- Goal: one list of protected roots for every case-creating/writing path.
- Goal: an ambiguous multi-profile home fails loudly rather than guessing.
- Non-goal: a home-level project registry or a directory scan.
- Non-goal: changing the explicit positional root's meaning.

## Decisions

- **Resolution order is explicit.** `resolveCasesRoot(positionalRoot)` reads
  `positionalRoot`, then `BSIM_CASES`, then `readSetup(home, profile)` for a
  unique record, then `./runs` with a warning. The home/profile come from the
  same `resolveHome`/`DEFAULT_PROFILE` path as setup; no second resolver.
- **Ambiguity is an error.** If the registry has two or more records and no
  explicit/env root, the resolver lists the profiles and asks for `BSIM_CASES`
  or a positional root. It does not pick the first.
- **The setup record is read without writing.** The resolver never upgrades a
  schema-1 record; it uses the `readSetup` compatibility reader.
- **Protected roots are one list.** `assertCaseRoot(dir, {write})` rejects the
  pack, profiles tree, sessions, `bizsim`, workspace-documents, and the home
  root itself. `init` uses it before staging; `list`/`index` use it when a
  write would occur (`index`). A read-only list of a protected root is still
  allowed to report an error, not to write.
- **The `./runs` fallback warns.** It is the repository development path; a
  deployment with no setup record and no env gets a warning that names the
  resolved path.
- **No auto-creation.** The resolver returns a path; `list` does not create it;
  `index` creates it only after the guard.

## Alternatives

- **Always require `BSIM_CASES` after setup.** Rejected: setup already records
  the root; asking the user to export it twice is the bug.
- **Pick the first setup record.** Rejected: it silently writes/listens in
  another profile's root.
- **Reject every case under the OS home.** Rejected: the approved default is
  `~/BizSim/cases`; only DSH-owned roots are forbidden.
- **Put the guard only in `init`.** Rejected: `index` writes `INDEX.md` and can
  pollute a protected root.

## Risks / Trade-offs

- [A stale setup record points at a missing root] → The resolver returns it;
  `list` reports no cases and `doctor` names the missing directory. It does not
  silently fall back to `./runs`.
- [A multi-profile home lacks a default profile] → The resolver errors; the
  user passes `BSIM_CASES` or a positional root.
- [A user intentionally indexes `./runs`] → The warning is visible; the
  explicit root path is still allowed.
- [The guard blocks a legitimate case at `$DSH_HOME`] → A case root at the home
  itself mixes app metadata and user content; it is not a supported layout.

## Migration Plan

No data migration. Existing explicit roots and `BSIM_CASES` are unchanged. A
shell that previously fell back to `./runs` now uses the setup record; this is
the intended fix. A multi-profile home needs one explicit root for `list`
until the user picks a profile.
