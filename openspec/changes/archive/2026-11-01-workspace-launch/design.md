# Design: workspace-launch

## Context

The workspace model is implemented (placement, creation, lifecycle, session), and
this round's work landed the last three pieces: `bsim start`, the doctor data
rows, and the regenerated manual at 0.2.0. The change records them as one
contract so the delivered behaviour has an owner.

## Goals / Non-Goals

- Goal: one command that launches the product on a chosen workspace.
- Goal: the two user-facing documents describe what the code does, at the same
  version.
- Non-goal: the page onboarding (`workspace-entry`), the sandbox write boundary,
  and any second runtime.

## Decisions

1. **`start` only plans and execs.** It resolves, sets `BSIM_WORKSPACE`, and
   hands the terminal to the native CLI; it never creates a profile, picks a
   port, or writes a run. `--dry-run` makes the resolution testable without a
   model or a server.
2. **A missing workspace is not an error at launch.** The page asks for one, so
   `start` omits the variable instead of failing; only an explicit invalid port
   fails.
3. **The manual is rewritten, not patched.** Its subject changed from "case
   root" to "workspace"; a patch would leave two vocabularies. The generator owns
   the text and the release gate owns its three header rows.
4. **Version and manual move together** (DR-8 amendment): 0.2.0 is cut here
   because this is where the tracked manual becomes true.

## Alternatives

- Keep `--data` as the documented path: rejected — it describes a root the
  product no longer owns; it stays only as a warned compatibility flag (T-022).
- Generate the manual from the README: rejected — the manual is a handoff for an
  installer, not a developer page; one template with version tokens is enough.

## Risks / Trade-offs

- [A stale tarball in `_dist/`] → the release gate pins the version row and the
  tarball name; `export-dist` rewrites both.
- [`start` inherits the terminal] → signals are forwarded and the exit status
  propagates; a wrapper that swallowed them would hide Ctrl-C.
