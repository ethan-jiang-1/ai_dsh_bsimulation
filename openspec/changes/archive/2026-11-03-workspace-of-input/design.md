# Design

## Context

`resolveTarget` (used by `start`) already classifies one input three ways. The
read commands and `doctor` do not use it: `runs.mjs` has a local `workspaceAt`
that appends `runs/`, and `doctor` has an inline expression that does the same.
The divergence is invisible until someone passes the run set itself, at which
point one path says "no runs" and the other says `PASS` about a directory that
does not exist.

## Goals / Non-Goals

- Goal: one function decides what a workspace input is; three call sites use it.
- Goal: a run set passed as a workspace fails with the parent directory in the
  message.
- Non-goal: changing `resolveTarget`'s classification, or accepting a run set as
  a workspace. The product's data card says the workspace is the project and
  `runs/` is the run set (D89/D90); accepting both would create two ways to name
  the same place.
- Non-goal: a new discovery rule. The existing `runs/` test (marker or a
  `state.json` child) is reused.

## Decisions

- **Refuse rather than normalize.** Auto-using the parent would make
  `--workspace runs` silently mean `--workspace .`, so a typo'd path and a
  correct one behave differently but look the same in output. An error that
  names the parent is one line to read and impossible to misread.
- **A directory that is both stays a workspace.** A project with a marker of its
  own and a qualifying `runs/` is a workspace; the refusal only applies when the
  path is a run set and *not* a workspace.
- **Doctor renders the refusal as a normal FAIL row.** Doctor must keep its
  contract of never throwing a raw error for a bad input.
- **Compare canonically, answer in the caller's spelling.** The first draft
  returned the canonical path and quietly rewrote every path a read command
  printed (`/var/...` became `/private/var/...` on macOS). A bug fix must not
  change the identity of a working directory, so the check compares canonical
  paths while the answer keeps the path the user passed.

## Alternatives

- *Have `runs.mjs` call `resolveTarget`.* Rejected as the direct change: the read
  commands accept a workspace only (they never take a run), and folding them into
  a three-way classifier would widen their contract. The shared function is the
  narrower one this change adds.
- *Only fix `list`.* Rejected: doctor would still pass a nonexistent path, and
  the "two answers" defect stays.
- *Silently normalize the run set to its parent.* Rejected above.

## Risks / Trade-offs

- A user who deliberately passes the run set now gets an error instead of an
  empty list. That is the point: the empty list was the lie.
- `doctor` starts a new failure mode for a bad `--workspace`; its tests cover the
  clean path and the new refusal.

## Migration Plan

No data migration. The refusal is input-validation only; stored setup records
already hold a project directory.
