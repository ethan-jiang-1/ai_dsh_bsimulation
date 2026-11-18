# Design

## Context

`numberFlag` converts whatever the parser produced; a valueless flag arrives as `true`,
which `Number()` turns into 1. The dsh preflight sits after `assertWorkspace(create)` in
setup, so the workspace is created before a missing host fails. The printed doctor line is
built from the home and profile only. Doctor's digest check is an error regardless of the
version relationship; `dshInvocation(flags)` ignores `setup.dsh`; `sameHome` compares
resolved strings; the workspace check fails when no workspace was recorded.

## Goals / Non-Goals

- Goal: the commands and the record describe the same deployment.
- Goal: a usage error or a missing host leaves nothing behind.
- Non-goal: change the record schema, the profile checks, or the port policy.
- Non-goal: turn a same-version digest mismatch into a warning.

## Decisions

1. **Validate flags before the host.** `numberFlag` rejects a boolean with the usage
   message, and setup parses the port before `dshVersion`, so a typo never probes a host.
2. **Preflight the host before `--create`.** The version check moves above the workspace
   boundary/creation; the boundary checks still run before any mkdir.
3. **Print the deployment.** The printed doctor line adds `--workspace` when recorded and
   `--dsh` when the invocation is not the bare `dsh`.
4. **Doctor comparisons follow the record.** A digest mismatch is an error only when the
   version matches (a changed version is an upgrade); `setup.dsh` supplies the host when no
   `--dsh` is given; homes compare by `realpath`; an absent workspace is a warning when the
   record has none and the caller did not pass one.
5. **Extract the record rows.** `setupRecordChecks` keeps `doctor.run` within its
   complexity budget.

## Alternatives

- **Parse flags with a schema.** A larger change than the card; `numberFlag` plus the
  boolean check is the minimal fix.
- **Delete the workspace on a failed preflight.** Rejected: the preflight now runs first,
  so there is nothing to delete.
- **Accept a symlink by resolving `--home`.** Rejected: the record keeps the user's
  spelling; the comparison is where the equivalence belongs.

## Risks / Trade-offs

- A user who relied on `--create` running before a bad host now gets no directory; that is
  the card's contract (no residue).
- A version-changing upgrade with a tampered same-version digest is still caught: the
  version equality is the discriminator.
- The printed command is longer; it is still one line.

## Migration Plan

No migration. Land the six regressions red, change the two commands, run the e2e lane,
re-cut the artifact, and archive with the cards.
