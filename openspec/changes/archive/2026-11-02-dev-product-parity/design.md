# Design

## Context

A run is meant to be self-sufficient: `bin/bsim` resolves a pack so a moved case
still works. Two files implement that resolution — the generated POSIX shell
wrapper and the platform-neutral `bsim.mjs` — and they were written at different
times with different orders. `67-dsh-pack-conformance` records the repository
fallback as a deliberate exception; it never said where in the order it sits.

Measured in this checkout (T): with `PATH` holding a stub `bsim` and a run inside
the repository, `./bin/bsim --help` printed the stub's output while
`node bin/bsim.mjs --help` printed the real CLI. Same run, same environment,
different pack.

## Goals / Non-Goals

Goals: one precedence in both resolvers; a branch every run can name; a parity
table that a gate keeps honest.

Non-goals: removing the isolation differences (runtime, home), removing the
repository fallback, changing install shapes, migrating existing runs.

## Decisions

### D-A `PATH` before the repository fallback

The fallback exists for a moved run whose pack is not otherwise reachable; it is a
last resort, and the POSIX wrapper already treated it that way. Making the `.mjs`
agree (rather than the reverse) keeps the more common configuration — an installed
`bsim` or a profile `.bin` on `PATH` — winning, which is also what a user sees.
A project that happens to contain `packages/bizsim-pack` no longer overrides an
installed CLI on any platform.

### D-B `--which` prints one machine-readable line

`bsim: branch=<BRANCH> cli=<absolute path>` with branches `BSIM_PACK`, `PATH`,
`REPO_FALLBACK`, and `DIRECT` (the CLI called without a resolver). One line, exit
0, no run read. A human reads it; a test parses it. Branch names are stable
identifiers, not prose, so a gate and a bug report can quote them.

`--which` is a resolver flag, not a run command: the resolver answers before it
delegates, and the CLI answers `DIRECT` when nothing wrapped it. That keeps the
answer available in every invocation path, including `node node_modules/.bin/...`.

### D-C The parity table lives in `dev/README.md`, the gate checks its shape

The table is the artefact a person reads before trusting a dev-green claim, so it
belongs with the isolation contract that already explains the dev home. The
`dev-parity` gate checks that the table exists with its four columns, that every
`P<n>` row the issue names is present, that `docs/guides/62-plugin-authoring.md`
still describes the three-command install, and that `dev/` does not reintroduce a
`link:`-first instruction. It deliberately does not judge whether an allowed
difference is truly harmless — that stays a human call, recorded in the row.

### D-D Existing runs keep their old resolver

`bsim init` writes the wrapper once; a run is an immutable artefact with a
write-once record. Rewriting a resolver inside a finished run would change bytes
the behaviour digest pins. `--which` therefore answers only for runs created after
this change; the README says so. A run that needs the answer can be re-created or
called through `BSIM_PACK`.

## Alternatives

- **Remove the repository fallback entirely.** Cleanest, but 67 records it as a
  deliberate exception for moved runs, and removing it breaks the "a moved run
  needs no pack" promise. Rejected: the defect is the disagreement, not the
  fallback.
- **Make the shell follow the `.mjs` (repository first).** Inverts the more common
  case and makes a stray `packages/bizsim-pack` in a user project shadow an
  installed CLI on every platform. Rejected on D-A.
- **Put the parity table in a new `docs/` page.** Then nobody reading `dev/README`
  — the file that explains how to run dev — would see it. Rejected.
- **Have the gate judge each allowed difference.** Not mechanically decidable
  ("is the runtime difference acceptable?"), and a gate that pretends to judge it
  would be the self-description the issue warns about. Rejected in D-C.

## Risks / Trade-offs

- A user project containing `packages/bizsim-pack` now resolves `PATH` first; that
  is the intended change and the `--which` line makes it visible.
- Two resolvers stay two files. Mitigation: the test runs both against the same
  three conditions, so a future edit to one red-lines the other.
- The parity table can rot into prose. Mitigation: the gate checks row presence
  and the guide link; the rows name files, so a missing file is visible in review.

## Migration Plan

1. New runs get the agreed precedence and `--which`.
2. Existing runs keep their wrapper; `dev/README.md` states this and offers
   `BSIM_PACK` as the explicit override.
3. No data, schema, or digest changes.
