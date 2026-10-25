# Design

## Context

DSH's `workingDirectory` service owns the effective session directory and
projects `working-directory/change` events. The immutable session header keeps
the original cwd. The host half currently reads the header in the HITL answerer
and the web-egress guard.

`bsim setup` currently installs `file:<packRoot>`; the release artifact is a
tarball produced by `pnpm pack`. The install smoke already proves the tarball
composes; the standalone command should be able to consume it directly.

## Goals / Non-Goals

- Goal: use the public service when available, with a header fallback for
  contexts that do not mount it.
- Goal: make `--from-tarball` a first-class setup input and record the installed
  identity.
- Non-goal: change the default source-directory setup, profile format, case
  format, CLI shape, or add a build output.

## Decisions

- **Helper, not a hard dependency.** `sessionDirectoryOf` calls
  `ctx.get('workingDirectory')` and uses `.get(session)` only when present and
  callable. A throw or missing service falls back to `session.header.cwd`; no
  `process.cwd()`.
- **Tarball is an input, not a second install path.** `--from-tarball` changes
  the install spec to `file:<absolute tgz>`; everything after install (profile
  patch, workspace documents, setup.json, doctor) is unchanged.
- **Installed identity is the record.** After install, compute
  `packIdentity(<profile>/node_modules/dsh-bizsim-pack)` and store that in
  `setup.json`; a source-tree digest would be the wrong authority.
- **Conflicts fail early.** `--from-tarball` with `--link` is refused; a missing
  or non-file tarball is refused before any write.
- **Smoke exercises the artifact.** `profile-smoke` passes its tarball to
  `bsim setup --from-tarball`, so the standalone flow and the tarball flow share
  one artifact.

## Alternatives

- **Read the session projection directly.** Loses because `workingDirectory` is
  the owner and handles the change event; a raw projection duplicates it.
- **Require the working-directory service.** Loses for headless/test contexts
  that do not mount it; fallback keeps compatibility.
- **Copy the tarball into the profile manually.** Loses because `dsh plugin add`
  owns install/provenance; setup should use the public command.

## Risks / Trade-offs

- [Service returns a different directory mid-session] → That is the intended
  behavior; the guard/HITL follow the effective directory.
- [Fake dsh installs only a package.json] → Installed identity still computes a
  digest over available files; tests assert shape, real tarball tests assert the
  full surface.
- [Tarball path is outside the pack] → `file:` uses an absolute path; setup.json
  records it; doctor checks the installed copy, not the source.
- [Tarball contains an older pack] → The installed identity is recorded; a case
  created with it pins that digest.

## Migration Plan

No migration. Source-directory setup remains the default. A tarball setup
creates the same profile shape; re-running with `--from-tarball` upgrades the
profile copy.
