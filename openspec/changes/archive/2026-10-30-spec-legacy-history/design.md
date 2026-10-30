# Design

## Context

`run-protocol` still carries legacy floor clauses, so the legacy purpose's "only the current protocol" claim is false. The "reference move" was a past refactor; the observable rule is that a v7 case keeps its root shims. The 19-file list is stated in the v8 structure requirement and again in a separate v7 requirement. The last `(I5)` label survives in the captured-research scenario.

## Goals / Non-Goals

- Goal: the legacy purpose, the v7 requirement title, and the 19-file rule each have one owner.
- Goal: the captured-research scenario names the assessment contract, not I5.
- Non-goal: change gates, migration, or the v7/v8 file sets.

## Decisions

- The purpose says the capability owns the v7/v8 forms while `run-protocol` keeps its own floors.
- The reference-move requirement is removed and re-added as `A v7 case keeps its root shims`; the body keeps the root files, new-run shims, and no-migration rules.
- The v8 structure requirement drops its trailing 19-file sentence; the v7 requirement remains the owner.
- The captured-research scenario says `the assessment gate fails (assessment)`, not `(I5)`.

## Alternatives

- Keep the reference-move title: rejected — it names a past action, not a behavior a reader can observe.
- Keep the 19-file sentence in both requirements: rejected — that is the duplicate this change removes.
- Delete the v7 requirement instead: rejected — the v7 gate is still supported and needs a named owner.

## Risks / Trade-offs

- Renaming the reference-move requirement moves one trace row; the row is moved in the same landing.
- Removing the 19-file sentence from the v8 requirement could hide the rule from a v8 reader; the requirement still points to the v7 case retaining the list, and the trace row is on the v7 requirement.

## Migration Plan

1. Edit the legacy `Purpose`.
2. Write the delta: REMOVED + ADDED reference move, MODIFIED v8 structure, MODIFIED captured research.
3. Move the reference-move trace row after archive; run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`.
