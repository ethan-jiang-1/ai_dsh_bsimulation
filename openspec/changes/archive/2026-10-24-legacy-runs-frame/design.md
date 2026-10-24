# Design

## Context

`legacy-runs-core` created the `legacy-runs` capability with three requirements
and removed them from `run-protocol` (42 → 39). The remaining two headline
compatibility requirements are still in `run-protocol`:

- `A v8 case starts without later-phase artifacts` (the v8 init artifact set)
- `The v8 frame carries the H0 question` (the v8 frame gate)

The five embedded compatibility clauses are not touched; they remain for
`run-protocol-slim`.

## Goals / Non-Goals

- Goal: move the two requirements verbatim; no gate, test, or run behavior
  changes.
- Goal: close the `run-protocol-split` card after this change archives.
- Non-goal: remove the five embedded clauses.
- Non-goal: reword or shorten the moved requirements.
- Non-goal: start the run-gates, case-artifacts, or run-protocol-slim work.

## Decisions

1. **ADDED to `legacy-runs`, REMOVED from `run-protocol`.** `legacy-runs` is an
   existing capability now, so the proposal lists it under Modified
   Capabilities and the delta uses `## ADDED Requirements` for the two new
   requirements. `run-protocol` uses `## REMOVED Requirements` with
   Reason/Migration. The archive adds the two and removes the two.

2. **The spec-trace rows move after archive.** The main specs do not change
   until the archive runs. Adding `legacy-runs` rows before that makes the
   `spec-trace` guard red; the two rows move in the archive commit.

3. **The card closes after this change.** The card names both changes; the
   `毕业门: 已过` flip becomes valid only when `legacy-runs-frame` exists.
   After the archive, the card's `## 落地关联` lists both dated changes and the
   card moves to `_backlog/_archive/issues/`.

4. **The follow-up capability cards stay separate.** `run-gates`,
   `case-artifacts`, and `run-protocol-slim` are written as scoped `_backlog`
   cards, not executed here.

## Alternatives

- **Move the last two with the core three.** Rejected: five ADDED requirements
  exceed the 2/4 envelope, and the core already landed.
- **Put the v8 init/frame requirements in a v8-only capability.** Rejected:
  the card's target shape is one `legacy-runs` capability; a second
  compatibility bucket would be a new boundary without a consumer.
- **Move the embedded clauses now.** Rejected: they mix current behavior with
  compatibility clauses; they need `MODIFIED`, and the card defers them.

## Risks / Trade-offs

- **The card's graduation can be flipped too early.** Mitigation: flip
  `毕业门` only after the change exists; keep it `未过` until then.
- **The process gate sees a new legacy requirement without a trace row.**
  Mitigation: the archive commit moves the two trace rows with the generated
  main spec.
- **The archive index is stale.** Mitigation: `pnpm openspec:index` and
  `pnpm openspec:check` before the commit.
- **The follow-up cards can look like work already scoped.** Mitigation: they
  are `推敲中` with `change_count: 0`; the split card only points at them.

## Migration Plan

1. Open `legacy-runs-frame` with the proposal, design, and tasks.
2. Land the deltas; `openspec validate --strict` green.
3. Archive; `legacy-runs` has five requirements, `run-protocol` has 37.
4. Move the two spec-trace rows, regenerate the index, flip the card's
   `毕业门: 已过`, and close it.
5. Create the run-gates, case-artifacts, and run-protocol-slim cards.
